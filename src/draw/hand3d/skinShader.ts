// 살 느낌 두 가지를 셰이더에 보탠다 (시안과 같다): 빛이 스며 그늘 경계가 붉게 번지는 것, 가까이 보면 보이는 피부결(반복 타일).
// 요철은 비스듬히 스치는 가장자리에서 줄이고, 뒤로 넘어간 법선은 보는 쪽으로 조금만 되돌린다(흰 점이 튀지 않게).
import * as THREE from 'three';

export function applySkinShader(material: THREE.MeshPhysicalMaterial, tile: THREE.Texture): void {
  const uniforms = { skinTile: { value: tile }, skinDetail: { value: 0.5 }, skinSoft: { value: 1 } };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D skinTile; uniform float skinDetail; uniform float skinSoft;`)
      .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE
  vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN.xy *= normalScale;
  vec3 cell = texture2D( skinTile, vNormalMapUv * 19.0 ).xyz; float skinMask = texelRoughness.b;
  mapN.xy += ( cell.xy * 2.0 - 1.0 ) * skinDetail * skinMask;
  diffuseColor.rgb *= 1.0 - 0.10 * cell.z * skinMask * skinDetail;
  vec3 eye = normalize( vViewPosition ), flatN = normalize( vNormal ) * faceDirection;
  mapN.xy *= smoothstep( 0.02, 0.38, dot( flatN, eye ) );
  normal = normalize( tbn * mapN ); float facing = dot( normal, eye );
  if ( ! ( facing > -0.9 ) ) { normal = flatN; facing = dot( normal, eye ); }
  normal = normalize( normal + eye * max( 0.0, 0.16 - facing ) );
#endif`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace(
        'vec3 irradiance = dotNL * directLight.color;',
        `float rawNL = dot( geometryNormal, directLight.direction ); vec3 wrap = vec3( 0.34, 0.12, 0.06 ) * skinSoft;
  vec3 irradiance = mix( vec3( dotNL ), clamp( ( vec3( rawNL ) + wrap ) / ( ( 1.0 + wrap ) * ( 1.0 + wrap ) ), 0.0, 1.0 ), skinSoft ) * directLight.color;`));
  };
}
