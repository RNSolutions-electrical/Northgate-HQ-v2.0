import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const file = name => readFileSync(new URL(name,import.meta.url),'utf8');
test('Wall navigation is available in production and staging and adjacent to to-dos',()=>{
 const planner=file('./daybook-source.html'), main=file('../../main.jsx');
 assert.match(planner,/pages\.splice\(2,0,\['wall','▤','Wall View'\]\)/);
 assert.match(main,/\['production', 'staging'\]\.includes\(appEnvironment\)/);
 assert.match(main,/daybookWallAvailable\) routes\.unshift\(\{\s*path: '\/daybook\/wall'/);
 assert.match(file('./DaybookWorkspace.jsx'),/navigate\('\/daybook\/wall'\)/);
});
test('Wall reads only its display endpoints, repolls, and clears on loss of access',()=>{
 const wall=file('./DaybookWall.jsx');
 assert.deepEqual([...wall.matchAll(/\.rpc\('([^']+)'(?:,|\))/g)].map(x=>x[1]),['get_daybook_wall_view','get_daybook_door_requests']);
 assert.match(wall,/intervalMs = 30000/);
 assert.match(wall,/visibilitychange/);
 assert.match(wall,/key=\{userId\}/);
 assert.match(wall,/setSnapshot\(null\);setStatus\('Wall View unavailable/);
});
test('Display title requires separate opt-in and restore cannot silently publish it',()=>{
 const planner=file('./daybook-source.html'), workspace=file('./DaybookWorkspace.jsx');
 assert.match(planner,/if\(show\)\{/);
 assert.match(planner,/w\.title\|\|''/);
 assert.match(planner,/Enter the title you want displayed on the wall/);
 assert.match(workspace,/if\(restoring\)for\(const entry of checked\.events\|\|\[\]\)delete entry\.wall/);
});
