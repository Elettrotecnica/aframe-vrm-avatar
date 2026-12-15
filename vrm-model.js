import { VRMLoaderPlugin, VRMUtils, VRMLookAt, VRMHumanBoneParentMap, VRMSpringBoneColliderShapeCapsule, VRMSpringBoneColliderShapeSphere } from '@pixiv/three-vrm';
import { createVRMAnimationClip, VRMAnimation, VRMAnimationLoaderPlugin, VRMLookAtQuaternionProxy } from '@pixiv/three-vrm-animation';
import { VRMSmoothLookAt } from './lib/vrm-smooth-look-at.js';

if (!window.AFRAME) {
  await import('aframe');
}

const getBoundingBox = (function () {
  const b = new THREE.Box3()
  return function (object) {
    object.updateMatrixWorld(true);
    b.setFromObject(object);
    return b;
  };
})();

const getSize = (function () {
  const size = new THREE.Vector3();
  return function (object) {
    return getBoundingBox(object).getSize(size);
  };
})();

window.AFRAME.registerSystem('vrm-model', {
  init: function () {
    this.loader = new THREE.GLTFLoader();

    const gltf = this.el.systems['gltf-model'];

    const dracoLoader = gltf.getDRACOLoader();
    const meshoptDecoder = gltf.getMeshoptDecoder();
    const ktxLoader = gltf.getKTX2Loader();

    if (dracoLoader) {
      this.loader.setDRACOLoader(dracoLoader);
    }
    if (meshoptDecoder) {
      this.ready = meshoptDecoder.then(function (meshoptDecoder) {
        self.loader.setMeshoptDecoder(meshoptDecoder);
      });
    } else {
      this.ready = Promise.resolve();
    }
    if (ktxLoader) {
      this.loader.setKTX2Loader(ktxLoader);
    }

    this.loader.crossOrigin = 'anonymous';
    this.loader.register( ( parser ) => {
      // Enable loading VRM animations
      return new VRMAnimationLoaderPlugin( parser );
    });
    this.loader.register( ( parser ) => {
      // Enable thumbnail loading
      const plugin = new VRMLoaderPlugin( parser );
      plugin.metaPlugin.needThumbnailImage = true;
      return plugin;
    });
  },
  getChildrenBones: (function () {
    const parentToChildren = {};
    return function (parent) {
      if (!parentToChildren[parent]) {
        const children = [parent];
        for (const parent of children) {
          for (const child in VRMHumanBoneParentMap) {
            if (VRMHumanBoneParentMap[child] === parent) {
              children.push(child);
            }
          }
        }
        children.shift();
        parentToChildren[parent] = children;
      }
      return parentToChildren[parent];
    }
  })(),
  load: function (src, onload, onprogress, onerror) {
    this.ready.then(() => {
      this.loader.load(src, onload, onprogress, onerror);
    });
  }
});

window.AFRAME.registerComponent('vrm-animation', {
  multiple: true,
  schema: {
    src: {
      type: 'model'
    },
    index: {
      type: 'int',
      default: 0
    },
    name: {
      type: 'string'
    },
    clampWhenFinished: {
      type: 'boolean',
      default: false
    },
    loop: {
      type: 'string',
      default: 'LoopRepeat',
      oneOf: ['LoopRepeat', 'LoopOnce', 'LoopPingPong']
    },
    repetitions: {
      type: 'number',
      default: Infinity
    },
    timeScale: {
      type: 'number',
      default: 1.0
    },
    weight: {
      type: 'number',
      default: 1.0
    },
    fadeIn: {
      type: 'number',
      default: 0
    },
    fadeOut: {
      type: 'number',
      default: 0
    },
    excludeBones: {
      type: 'array',
      default: []
    },
    excludeChildrenOfBones: {
      type: 'array',
      default: []
    }
  },
  init: function () {
    this.format = 'vrma';
    this.vrmSystem = this.el.sceneEl.systems['vrm-model'];
  },
  filterBones: (function () {
    const excludedBones = [];
    return function (animation) {
      excludedBones.length = 0;
      excludedBones.push(...this.data.excludeBones);
      for (const parent of this.data.excludeChildrenOfBones) {
        excludedBones.push(...this.vrmSystem.getChildrenBones(parent));
      }
      for (const bone of excludedBones) {
        for (const property in animation.humanoidTracks) {
          const tracks = animation.humanoidTracks[property];
          tracks.delete(bone);
        }
      }
      return animation;
    }
  })(),
  setVrmFeatures() {
    this.clipName = this.data.name ? this.data.name : this.id;
    this.clampWhenFinished = this.data.clampWhenFinished;
    this.loop = THREE[this.data.loop];
    this.repetitions = this.data.repetitions
    this.timeScale = this.data.timeScale;
    this.weight = this.data.weight;
    this.fadeIn = this.data.fadeIn;
    this.fadeOut = this.data.fadeOut;
    const animation = this.vrmAnimations[this.data.index];
    if (!animation) {
      this.animation = null;
      console.warn('No animation found');
      return;
    }
    this.animation = this.filterBones(animation);
  },
  setAnimations(animations) {
    this.vrmAnimations = animations;
    this.setVrmFeatures();
  },
  update: function () {
    const src = this.data.src;
    const el = this.el;

    if (this.animation &&
        this.data.src === this.oldData.src &&
        this.data.excludeBones === this.oldData.excludeBones &&
        this.data.excludeChildrenOfBones === this.oldData.excludeChildrenOfBones) {
      this.setVrmFeatures();
      return;
    }

    if (!src) { return; }

    this.vrmSystem.load(
      src,

      ( gltf ) => {
        // We do not care about possible models here.
        delete gltf.scene;

        this.setAnimations(gltf.userData.vrmAnimations);

        el.emit('model-loaded', this);
      }, undefined /* onProgress */, (error) => {
        const message = (error && error.message) ? error.message : 'Failed to load VRMA model';
        console.warn(message);
        el.emit('model-error', this);
      }
    );
  }
});

window.AFRAME.registerComponent('vrm-hand-gestures', {
  init:(function () {
    const quat = new THREE.Quaternion();
    const eul = new THREE.Euler();

    function eulerToQuatArray(euler) {
      eul.setFromVector3(euler, 'XYZ');
      quat.setFromEuler(eul);
      return quat.toArray();
    }

    const identityQuat = [0, 0, 0, 1];

    const times = [0, 0.15];

    const gestures = {
      LeftHandOpen: {
        leftThumbProximal        : { x: 0, y: 0, z: 0 },
        leftThumbDistal          : { x: 0, y: 0, z: 0 },
        leftIndexProximal        : { x: 0, y: 0, z: 0 },
        leftIndexIntermediate    : { x: 0, y: 0, z: 0 },
        leftIndexDistal          : { x: 0, y: 0, z: 0 },
        leftMiddleProximal       : { x: 0, y: 0, z: 0 },
        leftMiddleIntermediate   : { x: 0, y: 0, z: 0 },
        leftMiddleDistal         : { x: 0, y: 0, z: 0 },
        leftRingProximal         : { x: 0, y: 0, z: 0 },
        leftRingIntermediate     : { x: 0, y: 0, z: 0 },
        leftRingDistal           : { x: 0, y: 0, z: 0 },
        leftLittleProximal       : { x: 0, y: 0, z: 0 },
        leftLittleIntermediate   : { x: 0, y: 0, z: 0 },
        leftLittleDistal         : { x: 0, y: 0, z: 0 },
      },
      LeftHandThumb: {
        leftThumbProximal        : { x: 0, y: 0, z: 0 },
        leftThumbDistal          : { x: 0, y: 0, z: 0 },
        leftIndexProximal        : { x: 0, y: 0, z: -1.4 },
        leftIndexIntermediate    : { x: 0, y: 0, z: -1.4 },
        leftIndexDistal          : { x: 0, y: 0, z: -1.4 },
        leftMiddleProximal       : { x: 0, y: 0, z: -1.4 },
        leftMiddleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftMiddleDistal         : { x: 0, y: 0, z: -1.4 },
        leftRingProximal         : { x: 0, y: 0, z: -1.4 },
        leftRingIntermediate     : { x: 0, y: 0, z: -1.4 },
        leftRingDistal           : { x: 0, y: 0, z: -1.4 },
        leftLittleProximal       : { x: 0, y: 0, z: -1.4 },
        leftLittleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftLittleDistal         : { x: 0, y: 0, z: -1.4 },
      },
      LeftHandFist: {
        leftThumbProximal        : { x: -1, y: 1.8, z: 0 },
        leftThumbDistal          : { x: -0.5, y: -0.5, z: 0.5 },
        leftIndexProximal        : { x: 0, y: 0, z: -1.4 },
        leftIndexIntermediate    : { x: 0, y: 0, z: -1.4 },
        leftIndexDistal          : { x: 0, y: 0, z: -1.4 },
        leftMiddleProximal       : { x: 0, y: 0, z: -1.4 },
        leftMiddleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftMiddleDistal         : { x: 0, y: 0, z: -1.4 },
        leftRingProximal         : { x: 0, y: 0, z: -1.4 },
        leftRingIntermediate     : { x: 0, y: 0, z: -1.4 },
        leftRingDistal           : { x: 0, y: 0, z: -1.4 },
        leftLittleProximal       : { x: 0, y: 0, z: -1.4 },
        leftLittleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftLittleDistal         : { x: 0, y: 0, z: -1.4 },
      },
      LeftHandPoint: {
        leftThumbProximal        : { x: -1, y: 1.8, z: 0 },
        leftThumbDistal          : { x: -0.5, y: -0.5, z: 0.5 },
        leftMiddleProximal       : { x: 0, y: 0, z: -1.4 },
        leftMiddleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftMiddleDistal         : { x: 0, y: 0, z: -1.4 },
        leftRingProximal         : { x: 0, y: 0, z: -1.4 },
        leftRingIntermediate     : { x: 0, y: 0, z: -1.4 },
        leftRingDistal           : { x: 0, y: 0, z: -1.4 },
        leftLittleProximal       : { x: 0, y: 0, z: -1.4 },
        leftLittleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftLittleDistal         : { x: 0, y: 0, z: -1.4 },
      },
      LeftHandPistol: {
        leftThumbProximal        : { x: 0, y: 0, z: 0 },
        leftThumbDistal          : { x: 0, y: 0, z: 0 },
        leftMiddleProximal       : { x: 0, y: 0, z: -1.4 },
        leftMiddleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftMiddleDistal         : { x: 0, y: 0, z: -1.4 },
        leftRingProximal         : { x: 0, y: 0, z: -1.4 },
        leftRingIntermediate     : { x: 0, y: 0, z: -1.4 },
        leftRingDistal           : { x: 0, y: 0, z: -1.4 },
        leftLittleProximal       : { x: 0, y: 0, z: -1.4 },
        leftLittleIntermediate   : { x: 0, y: 0, z: -1.4 },
        leftLittleDistal         : { x: 0, y: 0, z: -1.4 },
      },
      RightHandOpen: {
        rightThumbProximal       : { x: 0, y: 0, z: 0 },
        rightThumbDistal         : { x: 0, y: 0, z: 0 },
        rightIndexProximal       : { x: 0, y: 0, z: 0 },
        rightIndexIntermediate   : { x: 0, y: 0, z: 0 },
        rightIndexDistal         : { x: 0, y: 0, z: 0 },
        rightMiddleProximal      : { x: 0, y: 0, z: 0 },
        rightMiddleIntermediate  : { x: 0, y: 0, z: 0 },
        rightMiddleDistal        : { x: 0, y: 0, z: 0 },
        rightRingProximal        : { x: 0, y: 0, z: 0 },
        rightRingIntermediate    : { x: 0, y: 0, z: 0 },
        rightRingDistal          : { x: 0, y: 0, z: 0 },
        rightLittleProximal      : { x: 0, y: 0, z: 0 },
        rightLittleIntermediate  : { x: 0, y: 0, z: 0 },
        rightLittleDistal        : { x: 0, y: 0, z: 0 },
      },
      RightHandThumb: {
        rightThumbProximal       : { x: 0, y: 0, z: 0 },
        rightThumbDistal         : { x: 0, y: 0, z: 0 },
        rightIndexProximal       : { x: 0, y: 0, z: 1.4 },
        rightIndexIntermediate   : { x: 0, y: 0, z: 1.4 },
        rightIndexDistal         : { x: 0, y: 0, z: 1.4 },
        rightMiddleProximal      : { x: 0, y: 0, z: 1.4 },
        rightMiddleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightMiddleDistal        : { x: 0, y: 0, z: 1.4 },
        rightRingProximal        : { x: 0, y: 0, z: 1.4 },
        rightRingIntermediate    : { x: 0, y: 0, z: 1.4 },
        rightRingDistal          : { x: 0, y: 0, z: 1.4 },
        rightLittleProximal      : { x: 0, y: 0, z: 1.4 },
        rightLittleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightLittleDistal        : { x: 0, y: 0, z: 1.4 },
      },
      RightHandFist: {
        rightThumbProximal       : { x: -1, y: -1.8, z: 0 },
        rightThumbDistal         : { x: -0.5, y: 0.5, z: -0.5 },
        rightIndexProximal       : { x: 0, y: 0, z: 1.4 },
        rightIndexIntermediate   : { x: 0, y: 0, z: 1.4 },
        rightIndexDistal         : { x: 0, y: 0, z: 1.4 },
        rightMiddleProximal      : { x: 0, y: 0, z: 1.4 },
        rightMiddleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightMiddleDistal        : { x: 0, y: 0, z: 1.4 },
        rightRingProximal        : { x: 0, y: 0, z: 1.4 },
        rightRingIntermediate    : { x: 0, y: 0, z: 1.4 },
        rightRingDistal          : { x: 0, y: 0, z: 1.4 },
        rightLittleProximal      : { x: 0, y: 0, z: 1.4 },
        rightLittleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightLittleDistal        : { x: 0, y: 0, z: 1.4 },
      },
      RightHandPoint: {
        rightThumbProximal       : { x: -1, y: -1.8, z: 0 },
        rightThumbDistal         : { x: -0.5, y: 0.5, z: -0.5 },
        rightMiddleProximal      : { x: 0, y: 0, z: 1.4 },
        rightMiddleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightMiddleDistal        : { x: 0, y: 0, z: 1.4 },
        rightRingProximal        : { x: 0, y: 0, z: 1.4 },
        rightRingIntermediate    : { x: 0, y: 0, z: 1.4 },
        rightRingDistal          : { x: 0, y: 0, z: 1.4 },
        rightLittleProximal      : { x: 0, y: 0, z: 1.4 },
        rightLittleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightLittleDistal        : { x: 0, y: 0, z: 1.4 },
      },
      RightHandPistol: {
        rightThumbProximal       : { x: 0, y: 0, z: 0 },
        rightThumbDistal         : { x: 0, y: 0, z: 0 },
        rightMiddleProximal      : { x: 0, y: 0, z: 1.4 },
        rightMiddleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightMiddleDistal        : { x: 0, y: 0, z: 1.4 },
        rightRingProximal        : { x: 0, y: 0, z: 1.4 },
        rightRingIntermediate    : { x: 0, y: 0, z: 1.4 },
        rightRingDistal          : { x: 0, y: 0, z: 1.4 },
        rightLittleProximal      : { x: 0, y: 0, z: 1.4 },
        rightLittleIntermediate  : { x: 0, y: 0, z: 1.4 },
        rightLittleDistal        : { x: 0, y: 0, z: 1.4 }
      }
    };

    const vrmAnimations = [];
    const vrmAnimationNames = [];

    for (const animationName in gestures) {
      const vrmAnimation = new VRMAnimation();
      vrmAnimation.duration = times[times.length - 1];
      const rotation = vrmAnimation.humanoidTracks.rotation;
      const tracks = [];
      for (const boneName in gestures[animationName]) {
        const euler = gestures[animationName][boneName];
        const targetQuat = eulerToQuatArray(euler);
        const track = new THREE.QuaternionKeyframeTrack(
          boneName,
          times,
          [...identityQuat, ...targetQuat]
        );
        rotation.set(boneName, track);
      }
      vrmAnimations.push(vrmAnimation);
      vrmAnimationNames.push(animationName);
    }

    return function () {
      for (let i = 0; i < vrmAnimations.length; i++) {
        const animation = vrmAnimations[i];
        const animationName = vrmAnimationNames[i];
        const compName =
              `vrm-animation__${this.attrName}_${animationName}`;
        this.el.setAttribute(
          compName,
          {
            name: animationName,
            index: i,
            clampWhenFinished: true,
            loop: 'LoopOnce',
            repetitions: 0,
            timeScale: 1,
            fadeIn: animation.duration,
            fadeOut: animation.duration
          }
        );
        this.el.components[compName].setAnimations(vrmAnimations);
      }
    };
  })()
});

window.AFRAME.registerComponent('vrm-model', {
  schema: {
    src: {type: 'model'},
    firstPerson: {
      type: 'boolean',
      default: false
    },
    height: {
      type: 'number',
      default: 1.6
    },
    lookAt: {
      type: 'selector',
      default: 'a-camera,[camera]'
    },
    expressions: {
      type: 'array',
      default: []
    },
    animations: {
      type: 'array',
      default: []
    },
    animationEntities: {
      type: 'selectorAll',
      default: 'a-scene'
    },
    vrmSkinnedMeshName: {
      type: 'string',
      default: 'vrm-model__humanBones'
    },
    debugMode: {
      type: 'string', default: 'none',
      oneOf: ['none', 'normal', 'litShadeRate', 'uv']
    }
  },
  events: {
    'model-loaded': function (evt) {
      if (this.mixer && this.data.animationEntities.includes(evt.target)) {
        this.setAnimations();
      }
    }
  },
  init: function () {
    this.format = 'vrm';

    this.mixer = null;

    this.vrmClips = {};
    this.vrmAnimationComponents = [];
  },
  clear() {
    const el = this.el;
    const model = this.model;
    if (!model) { return; }

    this.mixer?.stopAllAction();
    this.mixer?.uncacheRoot(model);
    for (const clipName in this.vrmClips) {
      delete this.vrmClips[clipName];
    }

    const vrmData = this.vrmData;
    el.removeObject3D('mesh');
    VRMUtils.deepDispose( vrmData.vrm.scene );
    for (const data in vrmData) {
      delete vrmData[data];
    }
  },
  uncacheClip(clipName) {
    if (clipName in this.vrmClips) {
      const cache = this.vrmClips[clipName];
      const cachedClip = cache.clip;
      this.mixer?.existingAction(cachedClip)?.stop();
      this.mixer?.uncacheClip(cachedClip);
      delete cache.animation;
      delete cache.clip;
    }
  },
  getVrmAnimationComponents: (function () {
    const elements = [];
    return function () {
      elements.length = 0;
      elements.push(this.el);
      elements.push(...this.data.animationEntities);
      const components = this.vrmAnimationComponents;
      components.length = 0;
      for (const el of elements) {
        for (const id in el.components) {
          const component = el.components[id];
          if (component.name === 'vrm-animation') {
            components.push(component);
          }
        }
      }
      return components;
    };
  })(),
  getBone(boneName) {
    return this.vrmData?.vrm.humanoid.normalizedHumanBones[boneName]?.node;
  },
  requireAnimationClip(clipName, animation) {
    let clip;
    if (clipName in this.vrmClips) {
      const cache = this.vrmClips[clipName];
      if (cache.animation === animation) {
        clip = cache.clip;
      }
    }

    if (!clip) {
      const vrm = this.vrmData.vrm;
      clip = createVRMAnimationClip(animation, vrm);
      this.uncacheClip(clipName);
      if (!(clipName in this.vrmClips)) {
        this.vrmClips[clipName] = {};
      }
      const cache = this.vrmClips[clipName];
      cache.animation = animation;
      cache.clip = clip;
    }

    return clip;
  },
  requireClipAction(clipName) {
    const vrmAnimations = this.vrmData.vrmAnimations;
    if (vrmAnimations && vrmAnimations[clipName]) {
      const animation = vrmAnimations[clipName];
      const clip = this.requireAnimationClip(clipName, animation);
      const clipAction = this.mixer.clipAction(clip);
      clipAction.__fadeInDuration = 0;
      clipAction.__fadeOutDuration = 0;
      return clipAction;
    }

    for (const component of this.vrmAnimationComponents) {
      if (component.clipName === clipName &&
          component.animation) {
        const animation = component.animation;
        const clip = this.requireAnimationClip(clipName, animation);
        const clipAction = this.mixer.clipAction(clip);
        clipAction.clampWhenFinished = component.clampWhenFinished;
        clipAction.loop = component.loop;
        clipAction.repetitions = component.repetitions;
        clipAction.timeScale = component.timeScale;
        clipAction.weight = component.weight;
        clipAction.__fadeInDuration = component.fadeIn < 0 ? clip.duration : component.fadeIn;
        clipAction.__fadeOutDuration = component.fadeOut < 0 ? clip.duration : component.fadeOut;
        return clipAction;
      }
    }

    this.uncacheClip(clipName);

    console.warn('No animation found for ', clipName);
  },
  setFirstPerson() {
    const vrm = this.vrmData.vrm;
    const isFirstPerson = this.data.firstPerson;
    this.isFirstPerson = isFirstPerson;

    if (!isFirstPerson) { return; }

    const firstPerson = vrm.firstPerson;
    const firstPersonOnlyLayer = firstPerson.firstPersonOnlyLayer;
    const thirdPersonOnlyLayer = firstPerson.thirdPersonOnlyLayer;

    const camera = this.el.sceneEl.camera;
    const layers = camera.layers;

    firstPerson.setup();
    layers.enable( firstPersonOnlyLayer );
    layers.disable( thirdPersonOnlyLayer );
  },
  setHeight() {
    const vrm = this.vrmData.vrm;
    const size = getSize(vrm.scene);
    const vrmHeight = size.y;
    const targetHeight = this.data.height;
    const scale = targetHeight / vrmHeight;

    // See https://github.com/pixiv/three-vrm/blob/dev/guides/spring-bones-on-scaled-models.md
    vrm.scene.scale.setScalar( scale );

    // scale joints
    for ( const joint of vrm.springBoneManager.joints ) {
      joint.settings.stiffness *= scale;
      joint.settings.hitRadius *= scale;
    }

    // scale colliders
    for ( const collider of vrm.springBoneManager.colliders ) {
      const shape = collider.shape;
      if ( shape instanceof VRMSpringBoneColliderShapeCapsule ) {
        shape.radius *= scale;
        shape.tail.multiplyScalar( scale );
      } else if ( shape instanceof VRMSpringBoneColliderShapeSphere ) {
        shape.radius *= scale;
      }
    }

    vrm.scene.updateMatrixWorld(true);
  },
  setupLookAt() {
    const vrm = this.vrmData.vrm;
    // Replace the lookAt with the extended one.
    const smoothLookAt = new VRMSmoothLookAt( vrm.humanoid, vrm.lookAt.applier );
    smoothLookAt.copy(vrm.lookAt);
    vrm.lookAt = smoothLookAt;

    const lookAtProxy = new VRMLookAtQuaternionProxy(vrm.lookAt);
    lookAtProxy.name = 'lookAtProxy';
    vrm.scene.add(lookAtProxy);
  },
  setLookAt() {
    const vrm = this.vrmData.vrm;
    if (!this.isFirstPerson && this.data.lookAt && this.data.lookAt.object3D) {
      vrm.lookAt.target = this.data.lookAt.object3D;
    } else {
      vrm.lookAt.target = null;
    }
  },
  setDebugMode() {
    const vrm = this.vrmData.vrm;
    vrm?.scene.traverse( ( object ) => {
      if ( object.material ) {
	if ( Array.isArray( object.material ) ) {
          for (const material of object.material) {
            if ( material.isMToonMaterial ) {
	      material.debugMode = this.data.debugMode;
	    }
          }
	} else {
          if ( object.material.isMToonMaterial ) {
	    object.material.debugMode = this.data.debugMode;
	  }
	}
      }
    });
  },
  setExpressions() {
    const vrm = this.vrmData.vrm;
    const expressionManager = vrm.expressionManager;
    for (const expression of expressionManager.expressions) {
      expressionManager.setValue(expression.expressionName, 0);
    }
    const expressions = this.data.expressions;
    for (let i = 0; i < expressions.length; i+=2) {
      expressionManager.setValue(expressions[i], expressions[i + 1]);
    }
  },
  setAnimations() {
    const animationComponents = this.getVrmAnimationComponents();

    for (const component of animationComponents) {
      if (!component.animation) {
        console.log('Deferring animations until vrma are loaded.');
        return;
      }
    }

    for (const animation of this.oldData.animations) {
      const isCurrentAnimation = this.data.animations.includes(animation);
      if (!isCurrentAnimation) {
        const animationAction = this.requireClipAction(animation);
        if (!animationAction) { continue; }
        animationAction.fadeOut(animationAction.__fadeOutDuration);
      }
    }
    for (const animation of this.data.animations) {
      const isPreviousAnimation = this.oldData.animations.includes(animation);
      const animationAction = this.requireClipAction(animation);
      if (!animationAction) { continue; }
      if (!isPreviousAnimation) {
        animationAction.reset();
      }
      animationAction.play();
      animationAction.fadeIn(animationAction.__fadeInDuration);
    }
  },
  setupVrmSkinnedMesh: (function () {
    const bufferGeometry = new THREE.BufferGeometry();
    const material = new THREE.MeshBasicMaterial();
    const vertices = new Float32Array([]);
    bufferGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(vertices, 3)
    );
    return function () {
      /* Here we build a minimal SkinnedMesh that is just meant to
       * contain the skeleton made of the normalzed VRM bones. These
       * are in fact not real bones, but they are still somewhat
       * "boney", to the point that such mesh and fake skeleton can be
       * looked up by the ik component and used as normal. Because the
       * Mesh has no vertices, it should not be visible at any
       * time. */
      if (!this.vrmSkinnedMesh) {
        const mesh = new THREE.SkinnedMesh(
          bufferGeometry,
          material
        );
        mesh.bind(new THREE.Skeleton());
        this.vrmSkinnedMesh = mesh;
      }

      const skinnedMesh = this.vrmSkinnedMesh;

      const vrm = this.vrmData.vrm;
      const humanoid = vrm.humanoid;
      const humanBones = humanoid.normalizedHumanBones;
      const skeleton = skinnedMesh.skeleton;
      const bones = skeleton.bones;

      bones.length = 0;
      for (const bone in humanBones) {
        const boneNode = humanBones[bone].node;
        boneNode.name = bone;
        bones.push(boneNode);
      }
      skeleton.init();

      vrm.scene.add(skinnedMesh);

      return skinnedMesh;
    };
  })(),
  setVrmSkinnedMesh() {
    const skinnedMesh = this.vrmSkinnedMesh;
    skinnedMesh.name = this.data.vrmSkinnedMeshName;
    skinnedMesh.visible = false;
  },
  setupVrmFeatures() {
    this.mixer = new THREE.AnimationMixer(this.model);
    this.setupVrmSkinnedMesh();
    this.setupLookAt();
    this.setVrmFeatures();
  },
  setVrmFeatures() {
    this.setFirstPerson();
    this.setHeight();
    this.setVrmSkinnedMesh();
    this.setLookAt();
    this.setDebugMode();
    this.setExpressions();
    this.setAnimations();
  },
  update: function () {
    this.src = this.data.src;
    const src = this.src;
    const el = this.el;
    let model = this.model;

    if (model && this.data.model === this.oldData.model) {
      this.setVrmFeatures();
      return;
    }

    this.system.load(
      src,

      ( gltf ) => {

        this.clear();

        model = gltf.scene;
        const vrmData = gltf.userData;
	const vrm = vrmData.vrm;

	// calling these functions greatly improves the performance
	VRMUtils.removeUnnecessaryVertices( model );
	VRMUtils.combineSkeletons( model );
	VRMUtils.combineMorphs( vrm );

	// Disable frustum culling
	vrm.scene.traverse(( obj ) => {
	  obj.frustumCulled = false;
	} );

	el.setObject3D('mesh', model);
        this.vrmData = vrmData;

        this.model = model;

        this.setupVrmFeatures();

        el.emit('model-loaded', this);
      }, undefined /* onProgress */, (error) => {
        const message = (error && error.message) ? error.message : 'Failed to load VRM model';
        console.warn(message);
        el.emit('model-error', this);
      }
    );
  },
  remove: function () {
    this.clear();
  },
  tick: function (t, dt) {
    const delta = dt / 1000;
    this.vrmData?.vrm.update(delta);
    this.mixer?.update(delta);
  }
});

window.AFRAME.registerComponent('vrm-blink', {
  dependencies: ['vrm-model'],
  schema: {
    blinkFrequency: {
      type: 'number',
      default: 0.25
    },
    blinkDuration: {
      type: 'number',
      default: 0.2
    }
  },
  events: {
    'model-loaded': function () {
      this.vrm = this.modelComponent.vrmData ?
        this.modelComponent.vrmData.vrm : null;
    }
  },
  init: function () {
    this.timer = null;
    this.modelComponent = this.el.components['vrm-model'];
    this.vrm = this.modelComponent.vrmData ?
      this.modelComponent.vrmData.vrm : null;
    this.blinkX = Math.PI;
  },
  play: function () {
    this.scheduleNextBlink();
  },
  pause: function () {
    window.clearTimeout(this.timer);
  },
  scheduleNextBlink() {
    const poissonCoefficient = -Math.log(1 - Math.random());
    const delaySeconds = poissonCoefficient / this.data.blinkFrequency;
    this.timer = window.setTimeout(
      () => {
        if (this.blinkX >= Math.PI) {
          this.blinkX = 0;
        }
        this.scheduleNextBlink();
      },
      delaySeconds * 1000
    );
  },
  tick: function (t, dt) {
    if (this.blinkX >= Math.PI) { return; }
    const blink = Math.sin(this.blinkX);
    this.blinkX += Math.PI * (dt / (this.data.blinkDuration * 1000));
    this.vrm?.expressionManager.setValue('blink', blink);
  }
});

//
// Local variables:
//    mode: javascript
//    js-indent-level: 2
//    indent-tabs-mode: nil
// End:
//
