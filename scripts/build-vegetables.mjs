import { copyFile, mkdir } from 'node:fs/promises';

const files = [
  'index.html',
  'privacy.html',
  'vegetables.html',
  'vegetables.css',
  'vegetables.js',
  'vegetable-model.js',
  'vegetable-data.json',
];
const source = new URL('../public/', import.meta.url);
const output = new URL('../vegetable-site/', import.meta.url);

await mkdir(output, { recursive: true });
await Promise.all(files.map((file) => copyFile(new URL(file, source), new URL(file, output))));
