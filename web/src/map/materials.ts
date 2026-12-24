import * as THREE from 'three'
import { CENTRE_X, CENTRE_Z } from './coordinates'

/** The hour of the week, shared by every shader so that night falls from east to west. */
export const hourUniform = { value: 12 }

const sunOverhead = `uniform float uHour;varying float vGlow;varying vec3 vBoard;
float darkness(vec3 p){
  float lon=p.x+${CENTRE_X.toFixed(1)}-80.,lat=(12.-p.z-${CENTRE_Z.toFixed(1)})*.01745;
  float h=(uHour+(lon+45.)/15.-12.)*.2618;
  // Height of the sun in December, in degrees.
  float sun=asin(clamp(sin(lat)*-.397+cos(lat)*.918*cos(h),-1.,1.))*57.3;
  return smoothstep(0.,1.,(5.-sun)/13.);
}`

/** Adds nightfall to a built-in material. */
function withNight<T extends THREE.Material>(material: T, night: [number, number, number]): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uHour = hourUniform
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
#ifdef USE_GLOW
attribute float glow;
#endif
varying float vGlow;varying vec3 vBoard;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vBoard=(modelMatrix*vec4(transformed,1.)).xyz;vGlow=0.;
#ifdef USE_GLOW
vGlow=glow;
#endif`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${sunOverhead}`)
      .replace(
        '#include <opaque_fragment>',
        `float dark=darkness(vBoard);
outgoingLight=mix(outgoingLight,outgoingLight*vec3(${night.map((v) => v.toFixed(2)).join()}),dark)
  +diffuseColor.rgb*vGlow*dark*1.5;
#include <opaque_fragment>`,
      )
  }
  material.customProgramCacheKey = () =>
    `night ${night.join()} ${'USE_GLOW' in (material.defines ?? {})}`
  return material
}

/** Draws every solid thing on the board. Colours and glow come with the shapes. */
export const solid = withNight(
  new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 }),
  [0.3, 0.38, 0.56],
)
solid.defines = { ...solid.defines, USE_GLOW: '' }

/** Flat paint for roads and routes. Routes stay bright at night. */
export const paint = (color: string, opacity = 1, night = 0.8) =>
  withNight(
    new THREE.MeshBasicMaterial({
      color,
      opacity,
      side: THREE.DoubleSide,
      toneMapped: false,
      transparent: true,
    }),
    [night, night, night],
  )
