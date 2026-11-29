import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { giftShell } from '../src/scene/giftShell.ts';

test('paper and ribbon each own their underside pixels, including where both bands cross', () => {
  for (const lined of [false, true]) {
    const mesh = new Mesh(giftShell(lined), [0,1,2].map(() => new MeshBasicMaterial()));
    for (const [x,z,material] of [[.031,.017,1], [.29,.019,1], [.024,.39,1], [.37,.28,0]]) {
      const ray = new Raycaster(new Vector3(x,-1,z), new Vector3(0,1,0));
      const hits = ray.intersectObject(mesh);
      assert.equal(hits.length, 1);
      assert.equal(hits[0].face.materialIndex, material);
    }
  }
});
