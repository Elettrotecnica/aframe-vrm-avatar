# A-Frame VRM Avatar Tools

This is a [@pixiv/three-vrm](https://github.com/pixiv/three-vrm),
[wLipSync](https://github.com/mrxz/wLipSync) and
[IK-threejs](https://github.com/upf-gti/IK-threejs) integration with
[A-Frame](https://aframe.io/) offering support for
[VRM humanoid models](https://github.com/vrm-c/vrm-specification),
Inverse Kinematic, audio lipsync and their combination to implement
full-body avatars in WebXR.

## Main Features

* Load VRM models on the scene and access their features such as
  expressions, animations and so on
* Lipsyinc audio from assets, microphone and arbitrary streams on VRM models
* Create Inverse Kinematik chains from the SkinnedMesh of GLTF models
* Use VRM models as full body avatars in your VR experience

## Quickstart

To include all A-Frame components and systems in this repository, you
can use something like:

```html
<head>
...
  <script type="importmap">
    {
      "imports": {
	"aframe": "https://aframe.io/releases/1.8.0/aframe.module.min.js",
	"three": "https://cdn.jsdelivr.net/npm/super-three@0.184.0/build/three.module.min.js",
	"three/addons/": "https://cdn.jsdelivr.net/npm/super-three@0.184.0/examples/jsm/",
	"@pixiv/three-vrm": "https://cdn.jsdelivr.net/npm/@pixiv/three-vrm@3/lib/three-vrm.module.min.js",
	"@pixiv/three-vrm-animation": "https://cdn.jsdelivr.net/npm/@pixiv/three-vrm-animation@3/lib/three-vrm-animation.module.min.js",
	"ikthree": "https://cdn.jsdelivr.net/gh/upf-gti/IK-threejs@main/build/ikthree.module.js",
	"wlipsync": "https://cdn.jsdelivr.net/npm/wlipsync/dist/wlipsync-single.js"
      }
    }
  </script>
  <script type="module">
    window.AFRAME_ASYNC = true;
    await import('/vrm-avatar.js');
    window.AFRAME.emitReady();
  </script>
...
</head>
```
For convenience, we provide a script generating the importmap for you
that you can just drop in your page *before any other module* like this:

```html
<head>
...
    <script src="importmap.js"></script>
    <script type="module">
      window.AFRAME_ASYNC = true;
      await import('/vrm-avatar.js');
      window.AFRAME.emitReady();
    </script>
...
</head>
```

See the [docs](docs/) for a description of the system and components.

See the [examples](examples/) for various usages of the integrations.
