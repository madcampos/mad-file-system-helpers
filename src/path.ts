/**
 * Split a path string into segments and normalize it.
 *
 * The normalization does the following:
 * - Removes empty path segments.
 * - Decode from URI parts to handle paths coming from URLs.
 *
 * @param path The path to split into segments
 */
export function pathToSegments(path: string) {
	const segments = path.split('/').filter(Boolean).map((part) => part.trim());

	return segments;
}

/**
 * Resolves a sequence of paths or path segments into an absolute path.
 * It is similar to node's `resolve` function.
 *
 * **Note**: If no absolute path is provided, the function prepends a `/`. It assumes the starting point is _always_ the file system root.
 *
 * @param paths A sequence of paths or path segments
 */
export function resolve(...paths: string[]) {
	// INfO: concatenate paths, reseting when an absolute path is present.
	let fullPath = '';
	for (const path of paths) {
		if (path.startsWith('/')) {
			fullPath = path;
		} else {
			fullPath = fullPath ? `${fullPath}/${path}` : path;
		}
	}

	// INFO: prepend initial slash.
	if (!fullPath.startsWith('/')) {
		fullPath = `/${fullPath}`;
	}

	// INFO: resolve `..`, `.`, and empty segments.
	const stack: string[] = [];
	const segments = pathToSegments(fullPath);

	for (const segment of segments) {
		if (segment === '..') {
			stack.pop();
		} else if (segment !== '.' && segment !== '') {
			stack.push(segment);
		}
	}

	return `/${stack.join('/')}`;
}

/**
 * Returns the directory name, given a path string.
 * It is similar to node's `dirname` fucntion.
 *
 * @param path The path to get the directory name
 */
export function dirname(path: string) {
	if (!path) {
		return '';
	}

	if (path === '/') {
		return '/';
	}

	const segments = pathToSegments(path);
	const dirSegments = segments.slice(0, -1);
	const resolvedPath = resolve(...dirSegments);

	return resolvedPath.replace(/^\//u, path.startsWith('/') ? '/' : '');
}

/**
 * Returns the name for the last part of a given path string.
 * It is similar to node's `basename` function.
 *
 * @param path The path to get the last part.
 * @param suffix An optional extension to remove from the item, like an extension.
 */
export function basename(path: string, suffix?: string) {
	const segments = pathToSegments(path);
	const lastSegment = segments.at(-1) ?? '';

	if (suffix && lastSegment.endsWith(suffix)) {
		return lastSegment.slice(0, -suffix.length);
	}

	return lastSegment;
}

/**
 * Returns the extension of the path, from the last occurrence of the `.` (dot) to the end of the string.
 * Returns an empty string if there is no dot or if the only dot is in the start of the string.
 * It is similar to node's `extname` function.
 *
 * @param path The path to get the extension
 */
export function extname(path: string) {
	const base = basename(path);
	const index = base.lastIndexOf('.');

	if (index <= 0) {
		return '';
	}

	return base.slice(index);
}

/**
 * Returns a relative path from `from` to `to`.
 *
 * @param from The path to start from
 * @param to The target path to reach
 */
export function relative(from: string, to: string) {
	const fromResolved = resolve(from);
	const toResolved = resolve(to);

	const fromSegments = pathToSegments(fromResolved);
	const toSegments = pathToSegments(toResolved);

	let i = 0;
	const minSegments = Math.min(fromSegments.length, toSegments.length);

	while (i < minSegments && fromSegments[i] === toSegments[i]) {
		i += 1;
	}

	const up = fromSegments.slice(i).map(() => '..');
	const down = toSegments.slice(i);

	const parts = [...up, ...down];

	if (parts.length === 0) {
		return '.';
	}

	return parts.join('/');
}

/**
 * Returns the common path shared by all the paths provided.
 *
 * **Note**: All paths are resolved before finding the common part.
 *
 * @param paths Two or more paths to find the common part.
 */
export function commonPath(...paths: string[]) {
	if (paths.length === 0) {
		return '/';
	}

	if (paths.length === 1) {
		// oxlint-disable-next-line typescript/prefer-nullish-coalescing
		return paths[0] || '/';
	}

	const segmentsList = paths.map((path) => pathToSegments(resolve(path)));

	let i = 0;
	const minSegments = Math.min(...segmentsList.map((segment) => segment.length));

	while (i < minSegments) {
		const currentSegment = segmentsList[0]?.[i];
		// oxlint-disable-next-line no-loop-func
		const isTheSameSegment = segmentsList.every((segment) => segment[i] === currentSegment);

		if (isTheSameSegment) {
			i += 1;
		} else {
			break;
		}
	}

	const commonSegments = segmentsList[0]?.slice(0, i) ?? [];

	return resolve(...commonSegments);
}

const RESTRICTED_NAMES = [
	'CON',
	'PRN',
	'AUX',
	'NUL',
	'COM1',
	'COM2',
	'COM3',
	'COM4',
	'COM5',
	'COM6',
	'COM7',
	'COM8',
	'COM9',
	'LPT1',
	'LPT2',
	'LPT3',
	'LPT4',
	'LPT5',
	'LPT6',
	'LPT7',
	'LPT8',
	'LPT9'
];

const RESTRICTED_CHARACTERS = [
	// INFO: C0 control characters
	// oxlint-disable-next-line no-magic-numbers unicorn/no-new-array
	...new Array(32).fill('').map((_, i) => String.fromCharCode(i)),
	// INFO: "del" character
	'\x7f',
	// INFO: C1 control characters
	// oxlint-disable-next-line no-magic-numbers unicorn/no-new-array
	...new Array(32).fill('').map((_, i) => String.fromCharCode(128 + i)),
	// INFO: characters not allowed on Windows/Linux/Mac
	// oxlint-disable-next-line unicorn/no-useless-spread
	...['*', '"', '/', '\\', '>', '<', ':', '|', '?', "'"],
	// INFO: also add "%" to make it easier to decode lone "%" symbols
	'%'
];

function defaultEncodeReplacer(segment: string) {
	const trimmedSegment = segment.trim();

	if (trimmedSegment === '..') {
		return '%2e%2e';
	}

	if (trimmedSegment === '.') {
		return '%2e';
	}

	if (RESTRICTED_NAMES.includes(trimmedSegment)) {
		// oxlint-disable-next-line typescript/no-misused-spread
		return [...trimmedSegment].map((char) => `%${char.charCodeAt(0).toString(16)}`).join('');
	}

	// oxlint-disable-next-line typescript/no-misused-spread
	const codePoints = [...trimmedSegment];
	let normalizedSegment = '';

	for (const codePoint of codePoints) {
		if (RESTRICTED_CHARACTERS.includes(codePoint)) {
			normalizedSegment += `%${codePoint.charCodeAt(0).toString(16)}`;
		} else {
			normalizedSegment += codePoint;
		}
	}

	return normalizedSegment;
}

/**
 * Encodes a path string, taking care of restricted characters and names and converting them to percent encoded characters.
 *
 * @param path The path to encode.
 * @param replacer A custom replacer function that will be invoked for each segment of the path.
 */
export function encodePath(path: string, replacer?: (segment: string) => string) {
	const segments = pathToSegments(path);

	return segments.map((segment) => (replacer ?? defaultEncodeReplacer)(segment)).join('/');
}

function defaultDecodeReplacer(segment: string) {
	return decodeURIComponent(segment.trim().replaceAll(/%(?![0-9a-fA-F]{2})/giu, '%25'));
}

/**
 * Decodes a path string, converting back from perdent encoded characters.
 *
 * @param path The path to decode.
 * @param replacer A custom replacer function that will be invoked for each segment of the path.
 */
export function decodePath(path: string, replacer?: (segment: string) => string) {
	const segments = pathToSegments(path);

	return segments.map((segment) => (replacer ?? defaultDecodeReplacer)(segment)).join('/');
}
