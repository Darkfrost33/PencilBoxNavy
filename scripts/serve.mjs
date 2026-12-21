import './build.mjs'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
createServer(async (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(await readFile('build/web/课桌海战.html'))
}).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173/'))
