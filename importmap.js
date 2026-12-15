/* Convenience script to add the relevant imports to the page
 * importmap. Existing importmap has the precedence on the imports we
 * set here, so you may specify your own three or wlipsync if you need
 * to and keep the other defaults. */

const script = document.querySelector('script[type=importmap]') ?
      document.querySelector('script[type=importmap]') :
      document.createElement('script');

const importMap = script.textContent === '' ?
      {imports: {}} :
      JSON.parse(script.textContent);

importMap.imports = Object.assign({
  'aframe': 'https://aframe.io/releases/1.8.0/aframe.module.min.js',
  'three': 'https://cdn.jsdelivr.net/npm/super-three@0.184.0/build/three.module.min.js',
  'three/addons/': 'https://cdn.jsdelivr.net/npm/super-three@0.184.0/examples/jsm/',
  '@pixiv/three-vrm': 'https://cdn.jsdelivr.net/npm/@pixiv/three-vrm@3/lib/three-vrm.module.min.js',
  '@pixiv/three-vrm-animation': 'https://cdn.jsdelivr.net/npm/@pixiv/three-vrm-animation@3/lib/three-vrm-animation.module.min.js',
  'ikthree': 'https://cdn.jsdelivr.net/gh/upf-gti/IK-threejs@main/build/ikthree.module.js',
  'wlipsync': 'https://cdn.jsdelivr.net/npm/wlipsync/dist/wlipsync-single.js'
}, importMap.imports);

script.type = 'importmap';
script.textContent = JSON.stringify(importMap);
document.head.append(script);

//
// Local variables:
//    mode: javascript
//    js-indent-level: 2
//    indent-tabs-mode: nil
// End:
//
