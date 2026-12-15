import { CanvasTexture, SRGBColorSpace, ShaderChunk, Vector3 } from 'three';

// Three r187. Occlusion of diffuse sky, luminaire and room bounce is
// independent of the selected plaster. Never multiply direct sun by AO.
const lighting = ShaderChunk.lights_fragment_begin
  .replace('rectAreaLight = rectAreaLights[ i ];', `$&
    rectAreaLight.color *= mix(0.035, 1.0, tmVis.g * (0.72 + 0.28 * tmVis.r));`)
  .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `$&
    vec3 tmOffset = vRoomPos - uLuminaire;
    float tmD2 = dot(tmOffset, tmOffset);
    float tmVertical = abs(tmOffset.y) * inversesqrt(max(tmD2, 0.0001));
    float tmSpread = mix(1.0, 0.17 + 1.18 * smoothstep(0.28, 0.84, tmVertical), uShade);
    #ifdef TM_OPEN_SHADE
      tmSpread *= mix(.88, 1.36, smoothstep(.05,.68,tmOffset.y));
    #endif
    // Finite source radius limits glare on nearby plaster, the diffuser and mirror.
    directLight.color *= tmD2 / (tmD2 + 0.19) * tmSpread * mix(0.065, 1.0, tmVis.b);`)
  // The atlas already includes soft shadows of the lamp on the room shell.
  // Vypnout preprocesorem, ne konstantou: jinak zůstane pointShadowMap aktivní a stěna
  // má večer a v noci 17 samplerů. Windows (ANGLE/D3D11) a Metal jich dovolí 16, program
  // se tam neslinkuje a místo stěrky je vidět holá zeď za ní.
  .replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getPointShadow\([^;]*;/, '#if TM_SURFACE == 0\n$&\n#endif');

const visibility = `
  vec3 tmVis = vec3(1.);
  float tmX = clamp(vRoomPos.x/5.4 + 0.5, 0.001, 0.999);
  float tmY = clamp(vRoomPos.y/2.75, 0.002, 0.998);
  float tmZ = clamp(vRoomPos.z/4.05, 0.002, 0.998);
  #if TM_SURFACE == 1
    tmVis = texture2D(uVisibility, vec2(tmX, tmZ * (432./944.))).rgb;
  #elif TM_SURFACE == 2
    // The chimney shares the wall finish, but lies outside the wall atlas.
    if (vRoomPos.z < 0.001) tmVis = texture2D(uVisibility, vec2(tmX, (440. + tmY*296.)/944.)).rgb;
  #elif TM_SURFACE == 3
    tmVis = texture2D(uVisibility, vec2(0.5*(step(0., vRoomPos.x)+tmZ), (744.+tmY*200.)/944.)).rgb;
  #endif
  #if TM_SURFACE == 3
    tmVis.g = mix(1., tmVis.g, 0.48);
  #endif
  #if TM_SURFACE == 1 || TM_SURFACE == 3
    tmVis = mix(tmVis, vec3(1.), smoothstep(3.75, 4.05, vRoomPos.z));
  #endif
`;

// Attenuate the ambient contribution around room junctions. Cooler window
// light transitions to warm diffuse bounce from the floor and lamps.
const bounce = `
  float tmSide = 2.7 - abs(vRoomPos.x);
  float tmEnd = 2.75 - vRoomPos.y;
  float tmEdge = 1.;
  #if TM_SURFACE == 1 || TM_SURFACE == 4
    tmEdge = min(tmSide, vRoomPos.z);
  #elif TM_SURFACE == 2
    tmEdge = min(tmSide, min(tmEnd, vRoomPos.y));
  #elif TM_SURFACE == 3
    tmEdge = min(vRoomPos.z, min(tmEnd, vRoomPos.y));
  #else
    tmEdge = min(0.12, vRoomPos.y) * 2.5;
  #endif
  float tmOcclusion = mix(0.055, 1., tmVis.r * tmVis.r) *
     (1. - 0.38 * exp(-max(0., tmEdge)*6.));
  float tmWindow = 1. - smoothstep(-2.70, 2.65, vRoomPos.x);
  vec3 tmBounce = mix(uFarFill, uNearFill, tmWindow);
  #if TM_SURFACE == 2 || TM_SURFACE == 3
    // Warm floor return fades with height, including on the window wall.
    tmBounce *= vec3(1.) + vec3(.38, .20, .04) * (1.-tmY) * (1.-tmY);
    tmOcclusion *= .36 + .64 * tmVis.r;
  #endif
  #if TM_SURFACE == 2
    // Additional diffuse return from the opposite wall, strongest at mid-height.
    tmBounce *= 1.13 + .88 * tmY * (1. - tmY);
    #ifdef TM_LAMP_RETURN
      // Světlo odražené od stropu a stínidla. Zachovat barvu okna
      // na vzdálené straně i kontakt nábytku z atlasu.
      vec3 gap = vRoomPos - uLuminaire;
      gap.y *= .62;
      tmBounce += uLampReturn / (1. + 1.35 * dot(gap,gap));
    #endif
  #elif TM_SURFACE == 1
    tmOcclusion *= .22 + .78 * tmVis.r * tmVis.r;
  #elif TM_SURFACE == 3
    // Distance from the reveal, in metres. The opposite wall sees the whole opening.
    vec2 gap = max(abs(vRoomPos.yz - vec2(1.45, 1.4)) - .9, 0.);
    float spill = 1. / (1. + 6. * dot(gap, gap));
    tmBounce *= vRoomPos.x < 0. ? .69 + 1.65 * spill : .78 + .34 * spill;
  #elif TM_SURFACE == 4
    vec2 delta = vRoomPos.xz - vec2(-2.1, 1.4);
    tmBounce *= vec3(1.09, 1.02, .94) * (.73 + 1.02 / (1. + .61 * dot(delta, delta)));
  #endif
  reflectedLight.indirectDiffuse *= tmOcclusion * tmBounce;
  reflectedLight.indirectSpecular *= mix(0.14, 1., tmOcclusion) * tmBounce;
`;

export function roomLighting(lamp, shaded, visibilityMap, lite) {
  const uniforms = {
    uVisibility: {value: visibilityMap}, uLuminaire: {value: lamp.position},
    uLampReturn: {value: new Vector3()},
    uShade: {value: shaded ? 1 : 0},
    uNearFill: {value: new Vector3()}, uFarFill: {value: new Vector3()}
  };
  const openShade = shaded && !lite;
  const attached = new Set();
  function attach(material, surface = 0) {
    if (!material.isMeshStandardMaterial || attached.has(material)) return;
    attached.add(material);
    const previous = material.onBeforeCompile;
    const cacheKey = material.customProgramCacheKey();
    const area = surface < 4 && !visibilityMap ? 0 : surface;
    const lampReturn = area === 2 && !lite;
    material.customProgramCacheKey = () => cacheKey + '/room-' + area + (openShade ? '/shade' : '') + (lampReturn ? '/return' : '');
    material.onBeforeCompile = function(shader,renderer) {
      previous.call(this,shader,renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec3 vRoomPos;\n' + shader.vertexShader.replace(
        '#include <project_vertex>', `#include <project_vertex>
          vec4 tmPos = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            tmPos = instanceMatrix * tmPos;
          #endif
          vRoomPos = (modelMatrix * tmPos).xyz;`);
      shader.fragmentShader = `#define TM_SURFACE ${area}
        ${openShade ? '#define TM_OPEN_SHADE' : ''}
        ${lampReturn ? '#define TM_LAMP_RETURN\nuniform vec3 uLampReturn;' : ''}
        varying vec3 vRoomPos;
        uniform sampler2D uVisibility;
        uniform vec3 uLuminaire, uNearFill, uFarFill;
        uniform float uShade;
        ` + shader.fragmentShader.replace('#include <lights_fragment_begin>', visibility + lighting)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + bounce);
    };
  }
  function fill(near,far) {
    const { r,g,b } = lamp.color;
    uniforms.uLampReturn.value.set(r,g,b).multiplyScalar(.16 * lamp.intensity);
    uniforms.uNearFill.value.fromArray(near);
    uniforms.uFarFill.value.fromArray(far);
  }
  return {attach,fill};
}

// Dvě roviny za sklem. Při otáčení kamery se větve posouvají vůči obzoru.
// V lehké verzi zůstává jediná neprůhledná mapa s oběma pásmy zeleně.
export function windowView(close = false, lite = false) {
  const canvas = document.createElement('canvas');
  canvas.width = lite ? 768 : 1536;
  canvas.height = lite ? 288 : 576;
  const ctx = canvas.getContext('2d');
  if (lite) ctx.scale(.5, .5);
  let seed = close ? 27 : 41;
  const random = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  function haze(y, h, top, bottom) {
    const g = ctx.createLinearGradient(0,y,0,y+h);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0,y,1536,h);
  }
  // Rozptýlené světlo chytá horní hranu trsů listí.
  function crown(x,y,r,palette) {
    for (let j=0; j<(lite ? 10 : 18); j++) {
      const angle = random()*Math.PI*2, d = Math.sqrt(random())*r;
      const cx = x + d*Math.cos(angle), cy = y + d*Math.sin(angle)*.78;
      for (let i=0; i<(lite ? 19 : 36); i++) {
        const u = random()-.5, v = random()-.5;
        if (u*u+v*v > .24) continue;
        ctx.fillStyle = palette[Math.max(0, Math.min(3, Math.floor(1.7-v*2+(y-cy)/r+random()*1.7-.85)))];
        const s = 1+random()*r*.125;
        ctx.fillRect(cx+u*r*.8, cy+v*r*.74, s, s*.78);
      }
    }
  }
  if (!close) {
    haze(0,310,'#80b4d7','#fff9ec');
    haze(310,266,'#bcc687','#586944');
    for (let x=0;x<1560;x+=20) {
      crown(x,290+14*Math.sin(x*.021)+random()*20,38,['#799386','#94ab98','#b2c4ac','#c3ceaf']);
    }
    for (let x=0;x<1560;x+=26) {
      crown(x,320+random()*16,35,['#495f49','#607955','#7d925b','#a1b56c']);
    }
    haze(342,65,'#c7ce88','#829356');
  }
  if (close || lite) {
    const leaves = ['#273e31','#486037','#788e45','#b4bd65'];
    function branch(x,y,a,len,width,depth) {
      const ex=x+len*Math.sin(a), ey=y-len*Math.cos(a);
      ctx.strokeStyle = width>4 ? '#534e39' : '#655e44';
      ctx.lineWidth=width;
      ctx.beginPath(); ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x+(ex-x)*.35+random()*6,y+(ey-y)*.68,ex,ey);
      ctx.stroke();
      if (!depth) return crown(ex,ey,13+random()*23,leaves);
      branch(ex,ey,a-.16-random()*.55,len*.76,width*.65,depth-1);
      branch(ex,ey,a+.12+random()*.62,len*.78,width*.63,depth-1);
    }
    for (let x=48;x<1580;x+=165+random()*114) {
      branch(x,390,random()*.3-.15,70+random()*36,7+random()*5,5);
    }
    for (let x=0;x<1570;x+=26) crown(x,388+random()*22,43,leaves);
    haze(403,173,'#415332','#212e26');
  }
  if (!lite) {
    ctx.filter = 'blur(1.1px)';
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(canvas,0,0);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
