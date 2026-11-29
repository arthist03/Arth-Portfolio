import * as THREE from 'three';

/**
 * Generates a rounded-corner architectural slab with clean beveled edges
 * so city sidewalks and plazas curve naturally at street junctions.
 */
export function createRoundedPlazaGeometry(
  width: number,
  depth: number,
  radius: number,
  height: number
): THREE.ExtrudeGeometry {
  const w = width * 0.5;
  const d = depth * 0.5;
  const r = Math.min(radius, w * 0.45, d * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -d);
  shape.lineTo(w - r, -d);
  shape.quadraticCurveTo(w, -d, w, -d + r);
  shape.lineTo(w, d - r);
  shape.quadraticCurveTo(w, d, w - r, d);
  shape.lineTo(-w + r, d);
  shape.quadraticCurveTo(-w, d, -w, d - r);
  shape.lineTo(-w, -d + r);
  shape.quadraticCurveTo(-w, -d, -w + r, -d);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, height - 0.02),
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.04,
    bevelSegments: 2,
    curveSegments: 8,
  });

  // Extrude runs along +Z; rotate so width/depth lie horizontally on XZ plane & thickness on +Y
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Aerodynamic concept rover body silhouette extruded with smooth chamfers.
 * Oriented along local Z (-Z forward nose, +Z fastback rear deck).
 */
export function createSculptedRoverShell(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // 2D side silhouette in (X = forward length, Y = height): nose at +X, tail at -X
  shape.moveTo(-1.18, 0.0);
  shape.lineTo(1.2, 0.0);
  shape.quadraticCurveTo(1.36, 0.06, 1.32, 0.24); // sculpted lower nose chin
  shape.quadraticCurveTo(1.22, 0.36, 0.78, 0.42); // sloped hood
  shape.quadraticCurveTo(0.45, 0.68, 0.05, 0.72); // swept cockpit canopy line
  shape.lineTo(-0.55, 0.72); // roof spine
  shape.quadraticCurveTo(-0.98, 0.66, -1.24, 0.42); // fastback rear slope
  shape.quadraticCurveTo(-1.32, 0.22, -1.18, 0.0);

  const width = 1.06;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 4,
    curveSegments: 12,
  });

  // Center width on Z first, then rotateY(+PI/2) so silhouette +X aligns with local -Z (nose forward!)
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Windshield tinted glass visor extruded cleanly over the hood slope.
 */
export function createRoverCanopyGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.48, 0.48);
  shape.lineTo(0.7, 0.41);
  shape.quadraticCurveTo(0.42, 0.67, 0.05, 0.71);
  shape.lineTo(-0.48, 0.71);
  shape.closePath();

  const width = 0.88;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.03,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Smooth tubular steel curve (rollbar, parabolic arch, cantilevered streetlamp, surgical cable).
 */
export function createTubeCurveGeometry(
  points: [number, number, number][],
  radius: number,
  tubularSegments = 24,
  radialSegments = 10
): THREE.TubeGeometry {
  const vecs = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const curve = new THREE.CatmullRomCurve3(vecs);
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}
