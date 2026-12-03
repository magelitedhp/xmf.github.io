import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,access,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {syncPages} from '../scripts/sync-pages.mjs';

test('Pages sync publishes current games and chunks and removes retired games while preserving domain and docs',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'yumo-pages-'));
  try{
    for(const dir of ['dist/assets','dist/games/current-game','docs/assets','docs/games/retired-game'])await mkdir(path.join(root,dir),{recursive:true});
    const files={
      'dist/index.html':'<script src="./assets/new.js"></script>',
      'dist/assets/new.js':'current-game',
      'dist/.nojekyll':'',
      'dist/games/current-game/index.html':'current game',
      'dist/games/current-game/cover.svg':'current cover',
      'docs/assets/old.js':'stale',
      'docs/games/retired-game/index.html':'retired game',
      'docs/games/retired-game/resources.zip':'retired resources',
      'docs/CNAME':'www.xuxy.cloud',
      'docs/music-api.md':'manual documentation',
      'docs/reader-default-books.md':'default books',
      'docs/reader-sources.md':'reader sources',
    };
    for(const[file,body]of Object.entries(files))await writeFile(path.join(root,file),body);
    await syncPages(root);
    for(const[file,body]of Object.entries(files)){
      if(file.startsWith('dist/'))assert.equal(await readFile(path.join(root,'docs',file.slice(5)),'utf8'),body);
      else if(!file.includes('/assets/')&&!file.includes('/games/'))assert.equal(await readFile(path.join(root,file),'utf8'),body);
    }
    await assert.rejects(access(path.join(root,'docs/assets/old.js')));
    await assert.rejects(access(path.join(root,'docs/games/retired-game')));
  }finally{await rm(root,{recursive:true,force:true});}
});

test('Pages sync refuses a missing build before altering existing published assets',async()=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'yumo-pages-'));
  try{
    await mkdir(path.join(root,'docs/assets'),{recursive:true});
    await writeFile(path.join(root,'docs/assets/old.js'),'keep');
    await assert.rejects(syncPages(root));
    assert.equal(await readFile(path.join(root,'docs/assets/old.js'),'utf8'),'keep');
  }finally{await rm(root,{recursive:true,force:true});}
});
