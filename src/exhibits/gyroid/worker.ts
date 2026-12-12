import { buildGyroidMesh, type GyroidBuildOptions } from './math';

self.onmessage = (e: MessageEvent<{ id: number; opts: GyroidBuildOptions }>) => {
  const { id, opts } = e.data;
  const mesh = buildGyroidMesh(opts);
  self.postMessage(
    { id, mesh },
    { transfer: [mesh.positions.buffer, mesh.normals.buffer, mesh.material.buffer] },
  );
};
