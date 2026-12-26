/// <reference types="@types/node" />

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// oxlint-disable-next-line no-underscore-dangle
const __filename = fileURLToPath(import.meta.url);
// oxlint-disable-next-line no-underscore-dangle
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

// Copy metadata files
const filesToCopy = ['README.md', 'LICENSE'];
for (const file of filesToCopy) {
	const srcPath = path.join(rootDir, file);
	if (fs.existsSync(srcPath)) {
		const destPath = path.join(distDir, file);
		fs.mkdirSync(path.dirname(destPath), { recursive: true });
		fs.copyFileSync(srcPath, destPath);
	}
}

// Rewrite package.json for dist
const pkgPath = path.join(rootDir, 'package.json');
if (fs.existsSync(pkgPath)) {
	const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

	// Copy files
	for (const entries of pkg.files ?? []) {
		const resolvedEntries = path.resolve(entries);
		if (resolvedEntries.startsWith(distDir)) {
			continue;
		}

		const entryList = fs.globSync(resolvedEntries);
		for (const entrySrc of entryList) {
			const entryDest = entrySrc.replace(rootDir, distDir);
			if (fs.existsSync(entrySrc)) {
				fs.mkdirSync(path.dirname(entryDest), { recursive: true });
				fs.copyFileSync(entrySrc, entryDest);
			}
		}
	}

	// Remove extra properties
	const installScripts = Object.fromEntries([
		['preinstall', pkg.scripts?.preinstall],
		['install', pkg.scripts?.install],
		['postinstall', pkg.scripts?.postinstall],
		['prepare', pkg.scripts?.prepare]
	].filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1] !== ''));

	delete pkg.devDependencies;
	delete pkg.devEngines;
	delete pkg.publishConfig;
	delete pkg.files;
	delete pkg.scripts;

	if (Object.values(installScripts).length > 0) {
		pkg.scripts = installScripts;
	}

	// Replace ./dist/ with ./ so all paths point to the root of the published package
	// oxlint-disable-next-line no-magic-numbers
	const distPkgContent = `${JSON.stringify(pkg, null, 2).replaceAll('./dist/', './')}\n`;

	// Write out the updated package.json to dist
	fs.writeFileSync(
		path.join(distDir, 'package.json'),
		distPkgContent,
		'utf8'
	);
}

// oxlint-disable-next-line no-console
console.log('Successfully prepared ./dist for publishing!');
