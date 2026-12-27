import test from 'node:test';
import assert from 'node:assert/strict';
import {findHoveredVx, longLabel, shortLabel, buildVxDrawCommands as draw, blocksHover, paintVx} from '../js/overlay/vx_overlay.js';
import {getState,setState,resetState,resetAnalysisState} from '../src/state/AppState.js';

const arms = [[[1,2],[3,4]]];
const records = [
  {cls:'fissure',kind:'V',id:3,points:[[0,0]],arms},
  {cls:'ridge',kind:'X',id:1,points:[[8,0],[12,0]],arms},
];
const view = {scale:2,panX:1,panY:3};

test('nearest point, strict CSS pixel threshold and editing modes', () => {
  for (const scale of [0.5,2]) {
    assert.equal(findHoveredVx(records,7,0,scale),1);
    for (const d of [19,20,21]) assert.equal(findHoveredVx(records,-d/scale,0,scale),d<20 ? 0 : null);
  }
  for (const mode of ['DRAW_POLYLINE','CROP_DRAG','EDIT_POINTS','ADD_DEPTH']) assert.ok(blocksHover(mode));
});
test('labels, strokes, hover order and PNG', () => {
  assert.deepEqual(records.map(shortLabel),['F-V3','R-X1']);
  assert.equal(longLabel({...records[1],id:3}),'Ridge X #3');
  const cmds = draw(records,true,0,view);
  assert.deepEqual(cmds.filter(c=>c.type==='line').map(c=>[c.color,c.width]),
    [['white',7],['#18ffff',4],['white',10],['#ffea00',7]]);
  assert.deepEqual(cmds[0].points,[[3,7],[7,11]]);
  assert.deepEqual(cmds.filter(c=>c.type==='circle').map(c=>c.radius),[5,5,7]);
  const tip = draw(records,false,1,view);
  assert.deepEqual(tip.map(c=>c.type),['line','line','circle','circle','box','text']);
  assert.deepEqual([tip[4].x,tip[4].y,tip[4].w],[31,-25,76]);
  assert.deepEqual(draw(records,false,1,view,true),[]);
  const png = draw(records,true,1,view,true);
  assert.equal(png[2].width,1);
  assert.equal(png.at(-1).text,'R-X1');
});
test('clear and unload discard hover and records', () => {
  for (const reset of [resetAnalysisState,resetState]) {
    setState({analysis:{vxRecords:records},hoverVx:1});
    reset();
    assert.equal(getState().hoverVx,null);
    assert.deepEqual(getState().analysis.vxRecords,[]);
  }
});

test('phone labels stay inside the photo viewport without changing export coordinates', () => {
  const labels = [];
  const ctx = {
    canvas: {clientWidth:320, clientHeight:180},
    save() {}, restore() {}, beginPath() {}, strokeText() {},
    measureText: () => ({width:42}),
    fillText: (...args) => labels.push(args),
  };
  const commands = [{type:'text', text:'F-V3', x:322, y:-6, size:8}];
  paintVx(ctx, commands, true);
  paintVx(ctx, commands);
  assert.deepEqual(labels, [['F-V3',262,15], ['F-V3',322,-6]]);
});
