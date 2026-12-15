# AFRAME VRM

## Libraries documentation

* [IK-threejs](https://github.com/upf-gti/IK-threejs/blob/main/docs/IKSolver.md)
* [@pixiv/three-vrm](https://github.com/pixiv/three-vrm)
* [wLipSync](https://github.com/mrxz/wLipSync)

## Contents

- [Considerations](#considerations-before-use)
- [Installation](#installation)
- [Basics](#basics)
  - [IK](#ik)
  - [VRM Model](#vrm-model)
  - [VRM Animations](#vrm-animations)
  - [Lipsync](#lipsync)
  - [VRM Avatar](#vrm-avatar)
- [Systems](#systems)
  - [ik-chain](#ik-chain)
  - [vrm-avatar](#vrm-avatar-1)
  - [vrm-avatar-hand](#vrm-avatar-hand)
  - [vrm-lipsync](#vrm-lipsync)
  - [vrm-model](#vrm-model-1)
- [Components](#components)
  - [ik-chain](#ik-chain-1)
  - [ik-constraint](#ik-constraint)
  - [ik-solver](#ik-solver)
  - [vrm-animation](#vrm-animation)
  - [vrm-avatar](#vrm-avatar-2)
  - [vrm-avatar-hand](#vrm-avatar-hand-1)
  - [vrm-blink](#vrm-blink)
  - [vrm-lipsync](#vrm-lipsync-1)
  - [vrm-mirror](#vrm-mirror)
  - [vrm-model](#vrm-model-2)
- [Accessing the underliying API](#accessing-the-underliying-api)

## Considerations Before Use

The original goal of this integration was to provide networked avatar
support into A-Frame that would be based on a documented and
interoperable standard. This happened to be VRM, which is an
exclusively full-body format. This comes with the additional challenge
of simulating things that typically a VR experience does not track,
such as arms, body, feet and legs. Enter Inverse Kinematic.

Plain VRM and IK systems and components have been implemented to be
independent and pretty much cover what the original libraries can
offer in relation with A-Frame. Avatar systems and components reflect
instead the practical needs that we were trying to address, namely:

* simulated body party should be convincing enough for the casual
  online interaction of a VR chat experience
* [hand-controls](https://aframe.io/docs/1.8.0/components/hand-controls.html)
  gestures should be supported
* desktop and headset should be supported
* all relevant avatar information should be streamable through a
  networked backend and appliable to a remote counterpart
* it should scale well enough

Under these guiding principles, decision have been taken that may or
not reflect the need of other users. For instance, hand-tracking is
currently not supported. If something could be improved that won't
break the aforementioned principles, PRs are an option.

## Installation

Both @pixiv/three-vrm and IK-threejs are built as modules and require
three.js imported as `three`. This means A-Frame should also be
imported as a module to not load conflicting three.js versions. There
are certainly other ways to make it work, like creating your own
AFrame build, but they go beyond the scope of this document.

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

Notice the wrapping javascript idiom. When loading modules
asyncronously, we need this to ensure that A-Frame will not start
initializing the scene before we finished loading our extra code. See
the [A-Frame documentation](https://aframe.io/docs/1.8.0/introduction/faq.html#can-i-load-a-frame-as-an-es-module)
for more details.

If you only need plain VRM model support, do something like:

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
      }
    }
  </script>
  <script type="module" src="vrm-model.js"></script>
...
</head>
```

Assuming `vrm-model.js` is the only module importing A-Frame on the
page, you won't need the wrapping idiom here.

If you instead just need IK for your SkinnedMeshes, use something like:

```html
<head>
...
  <script type="importmap">
    {
      "imports": {
	"aframe": "https://aframe.io/releases/1.8.0/aframe.module.min.js",
	"three": "https://cdn.jsdelivr.net/npm/super-three@0.184.0/build/three.module.min.js",
	"three/addons/": "https://cdn.jsdelivr.net/npm/super-three@0.184.0/examples/jsm/",
	"ikthree": "https://cdn.jsdelivr.net/gh/upf-gti/IK-threejs@main/build/ikthree.module.js"
      }
    }
  </script>
  <script type="module" src="ik-solver.js"></script>
...
</head>
```

To only use the lipsync features on a VRM, you will again need to wrap
your import:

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
	"wlipsync": "https://cdn.jsdelivr.net/npm/wlipsync/dist/wlipsync-single.js"
      }
    }
  </script>
  <script type="module">
    window.AFRAME_ASYNC = true;
    await import('/vrm-lipsync.js');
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
...
</head>
```

It is important that this script is put before any module is loaded,
or it won't have any effect. The resulting importmap will include all
of the dependencies needed for all system and components. It is also
possible to override the automatically generated map specifying your
own versions of some of the libraries. For instance, we may prefer the
vanilla three.js distribution instead of the super-tree fork we use by
default:

```html
<head>
...
  <script type="importmap">
    {
      "imports": {
        "three": "https://cdn.jsdelivr.net/npm/three@0.184.0/build/three.module.js"
	...
      }
    }
  </script>
  <script src="importmap.js"></script>
...
</head>
```

## Basics

### IK

`ik-solver` is the main IK component. Set it on a model with a named
[SkinnedMesh](https://threejs.org/docs/#SkinnedMesh) to generate a
solver for the model skeleton:

```html
<a-scene>
...
  <a-gltf-model
     src="#myskeletonmodel"
     ik-solver="skinnedMesh: mySkinnedMeshName" ...></a-gltf-model>
...
</a-scene>
```

The name of the SkinnedMesh must be known in advance, of course. The
examples here apply also to models loaded by the `vrm-model`
component.

The solver alone will not do anything until we define one or more
chains via the `ik-chain` component. The chains are defined on the
same entity where we defined the solver:

```html
<a-scene>
...
  <a-gltf-model
     src="#myskeletonmodel"
     ik-solver="..."
     ik-chain_lefthand="target: #apple; bones: hand, elbow, shoulder;"
     ...></a-gltf-model>
...
</a-scene>
```

You may define multiple chains for the same solver. They will all
affect the same SkinnedMesh. The bones that are part of the chain need
to be known in advance and are computed from last to first, e.g. the
`hand` will try to reach the `apple` and the rest of the arm will
follow.

When we do not specify any constraint, they will default to the `null`
constraint, which does not restrict any degree of freedom. constraints
can be defined directly on the entity, but if you end up repeating
them a lot, they can also be defined somewhere else (like the scene)
and be reused by multiple entities:

```html
<a-scene
  ik-constraint__left_elbow="type: HINGE; axis: 0 1 0; min: 2.0943952071129504; max: 4.71238898038469; twist: 0, 3.1415"
  ik-constraint__left_shoulder="type: BALLSOCKET; axis: 0 1 0; polar: 0, 3.1415; azimuth: 2.0943951023931957, 5.759586531581287; twist: -0.05, 0.05"
  ...
  >
  <a-gltf-model
     src="#myskeletonmodel"
     ik-solver="..."
     ik-chain_lefthand="target: #apple; bones: hand, elbow, shoulder; constraints: null, ik-constraint__left_elbow, ik-constraint__left_shoulder"
     ...></a-gltf-model>

  <a-gltf-model
     src="#myskeletonmodel2"
     ik-solver="..."
     ik-chain_lefthand="target: #pear; bones: hand2, elbow2, shoulder2; constraints: null, ik-constraint__left_elbow, ik-constraint__left_shoulder"
     ...></a-gltf-model>

</a-scene>
```

In the example we show that skeleton and bones for the two entities
does not have to be the same in order to use the same
ik-constraints. This could make sense or not, depending on your use
case.

### VRM Model

The basic example of loading a VRM model on the scene is not much
different than loading any gltf model:

```html
  ...
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1"
     ></a-entity>
  ...
```

In fact, a few facilities are set up to manipulate the various VRM
features. One can, for instance, make so that the avatar is happy
using the builtin expression animations like this:

```html
  ...
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1; expressions: happy, 1;"
     ></a-entity>
  ...
```

By default, the avatar looks at you (the camera). To make the avatar
look at something else do this:

```html
  ...
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1; lookAt: #target;"
     ></a-entity>
  ...
```

Any `vrm-model` comes with an "almost fake" SkinnedMesh, called by
default `vrm-model__humanBones` wrapping the
[standard humanoid skeleton](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md). This SkinnedMesh
cannot be displayed, but can be used to set up IK on a VRM model by
referring to the mesh name and the standard VRM bones, like this:

```html
  ...
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1;"
     ik-solver="skinnedMesh: vrm-model__humanBones;"
     ik-chain__left="target: a-camera; bones: leftHand, leftLowerArm, leftUpperArm"
     ></a-entity>
  ...
```

This last example will work on any VRM model and will make so that the
left hand will point to the camera, while the rest of the left arm
will follow.

There are quite a few options for the `vrm-model` component. Check the
documentation to see them all.

### VRM Animations

VRM models may come with animations of their own and they can be
activated on the single entity via the `animations` parameter:

```html
  ...
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1; animations: Idle"
     ></a-entity>
  ...
```

Alongside VRM, exists a standard called
[VRMA](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/humanoid.md). This
describes portable animations, that may be applied to any VRM
model. We support loading and using these animations via the
`vrm-animation` component. In this example we load such an animation
on the entity and activate it:

```html
  ...
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1; animations: Walk"
     vrm-animation__walk="name: Walk; src: #walk;"
     ></a-entity>
  ...
```

Because VRMA is a standard, it makes sense to be able to reuse the
animations on multiple entities instead of loading them again
everytime. Animations may also be defined on other entities (by
default, the scene) then referred by multiple `vrm-model` components:

```html
  ...
<a-scene
  vrm-animation__walk="name: Walk; src: #walk;"
  ...>
  <a-entity
     id="avatar_1"
     vrm-model="src: #avatar1; animations: Walk"
     ></a-entity>
  <a-entity
     id="avatar_2"
     vrm-model="src: #avatar2; animations: Walk"
     ></a-entity>
  ...
</a-scene>
```

`vrm-hand-gestures` is a convenience component that can be placed in
the same way as a `vrm-animation` component. It will define VRM
Animations for the basic hand gestures.

### Lipsync

Lipsync works by classifying the sound produced by an AudioSource into the
[phonemes supported by VRM](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/expressions.md#lip-sync-procedural)
and applying them to the model. We support this feature via the
`vrm-lipsync` component.

One can specify local sources such as the microphpone or an audio file
as a source:

```html
  ...
  <a-entity
     vrm-model="src: #avatar1"
     vrm-lipsync="src: #myspeech;"
     ></a-entity>
  ...
```

or

```html
  ...
  <a-entity
     vrm-model="src: #avatar1"
     vrm-lipsync="microphone: true"
     ></a-entity>
  ...
```

One can also set arbitrary streams on the component, coming, for
instance from a webRTC backend, via the API like this:

```javascript
  ...
  const entity = document.querySelector('#avatar');
  const targetLipsync = entity.components['vrm-lipsync'];
  targetLipsync.setStream(stream);
  ...
```

### VRM Avatar

The `vrm-avatar` component combines all of the features described
earlier. When set on the own camera entity (the default), the avatar
will appear as the body of the player and move, possibly in a
convincing way, according to the position of headset and controllers
(when available):

```html
  ...
  <a-entity
    id="my-avatar"
    vrm-avatar="src: #avatar; height: 1.72;"
    >
    <a-entity
      id="leftHand"
      hand-controls="hand: left"
      position="-0.3 0.8 0"
      >
    </a-entity>
    <a-entity
      id="rightHand"
      hand-controls="hand: right"
      position="0.3 0.8 0"
      >
    </a-entity>
  </a-entity>
  <a-camera>
  </a-camera>
  ...
```

Notice that the head is *not* the child of our model here. This is
important, as the head is the entity moving the body and not
vice-versa.

Notice also that the hands are instead created as children of the
model. This is because until our controllers are not active, hands
should move together with the body and look "normal" (hence an
explicit position). They are reparented outside the model only when
they move and put back inside once they stop.

3rd person avatars, defined on other entities on the scene, are
designed mainly with the goal of being piloted from a remote backend,
transmitting position, rotation and sound coming from another player:

```html
  ...
  <a-entity
    id="their-avatar"
    vrm-avatar="height: 1.72; src: #avatar; head: #their-head; leftHand: #their-lefthand; rightHand: #their-righthand"
    >
    <a-entity
      id="their-lefthand"
      position="-0.3 0.8 0"
      >
    </a-entity>
    <a-entity
      id="their-righthand"
      position="0.3 0.8 0"
      >
    </a-entity>
  </a-entity>
  <a-entity
    id="their-head"
    >
  </a-entity>
  ...
```

Notice how we need to specify head and hands entities explicitly
here. Moving a remote avatar means to transfer position and rotation
of head and hands to the respective entities. It is convenient that
these entities are known beforehand, because one typically needs to
address them by some form of selector, which we did not want to
perscribe.

Setting the height on a `vrm-avatar` is quite important, in order for
the avatar to fit. There is no easy way to guess it without some
calibration step, as the player may not be standing when entering the
experience.

## Systems

### `ik-chain`

This system has no scheme and is responsible for updating IK chains
whenever a relevant IK constraint changes on the scene by reacting to
the `constraint-changed` event.

It is not meant to be used directly.

### `vrm-avatar`

This system has no scheme and is responsible for setting gestures
animation and IK constraints on the scene to be used by avatars.

It is not meant to be used directly.

### `vrm-avatar-hand`

This system has no scheme and is responsible for setting the correct
hand bone on on component instances when the VRM avatar has loaded by
reacting to the `model-loaded` event.

It is not meant to be used directly.

### `vrm-lipsync`

This system has no scheme and is responsible for resuming the
AudioContext on component instances, hence starting lipsync, when the
user interacts with the page by reacting to the `click` event.

It is not meant to be used directly.

### `vrm-model`

This system has no scheme and is mainly responsible for instantiating
the VRM GLTF loader, reused by other components via its `load` method.

It also provides the `getChildrenBones` method, used to manipulate
animations and exclude some of the bones to be affected.

This system is not meant to be used directly.

## Components

### `ik-chain`

This component represents two or more bones in a model SkinnedMesh
bound by an IK chain pointing to a target. It must be set together
with a valid `ik-solver` component.

This component can be specified multiple times to define multiple IK
chains on the same solver.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| bones       |  | array of valid names of bone Object3Ds belonging to the skeleton of a SkinnedMesh |
| constraintEntities | `a-scene`    | selectorAll specifiying where on the scene should we look for ik-constraints. This always includes also the own entity. |
| constraints | `null` constraints | valid names of constraints this component can access, as determined by `constraintEntities`, applied to the respective bone in `bones` and the next one in the chain. `null` is valid, and actually always mandatory for the first constraint. See [IK-threejs](https://github.com/upf-gti/IK-threejs/blob/main/docs/IKSolver.md#iksolver---threejs) |
| target |  | selector of the entity on the scene this chain should target. |

### `ik-constraint`

This component represents a constraint enforced between two bones in a
IK chain. Its properties map those described by
[IK-threejs constraint types](https://github.com/upf-gti/IK-threejs/blob/main/docs/Constraint%20Types.md).

Constraints should be reused, when possible and defined on the scene
or other convenient entity so that multiple chains can refer to them.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| type |  | Options: `OMNI`, `HINGE`, `BALLSOCKET` |
| axis |  | vec3 constraint axis for `HINGE` and `BALLSOCKET` constraints. |
| min |  | minimum rotation of a `HINGE` constraint in radians. |
| max |  | maximum rotation of a `HINGE` constraint in radians. |
| twist |  | array of at most two elements, expressing min and max twist angle in radians. |
| polar |  | array of at most two elements, expressing min and max polar angle in radians. Only applies to `BALLSOCKET` constraints. |
| azimuth |  | array of at most two elements, expressing min and max azimuth angle in radians. Only applies to `BALLSOCKET` constraints. |

#### Events

| Event         | Description |
| ------------- | ----------- |
| constraint-changed | Fired when a constraint is updated. `ik-chain` components react by rebuilding the chain. |

### `ik-solver`

This component represents the IK engine on a 3D model. It needs a
named SkinnedMesh defined on the entity, from which it will create an
IKSolver object. Multiple IK chains defined on the entity will refer
to the same solver.

Most properties are optional and map those seen at [IKSolver - ThreeJs](https://github.com/upf-gti/IK-threejs/blob/main/docs/IKSolver.md#iksolver---threejs).

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| skinnedMesh |  | Object3D.name of the SkinnedMesh we will use to create the solver. |
| type | `FABRIKSolver` | Options: `FABRIKSolver`, `CCDIKSolver` |
| constraintsEnabler | `true` | boolean telling whether to enable/disable all constraints on the solver. |
| thresholdCosAngle | `[-1, 1]` | array of at most 2 elements. Minimum change of angle to be considered a movement. COS( angle ). |
| thresholdAngle | | (number) alias of thresholdCosAngle, where the angle is expected instead of the Cos(Angle). |
| thresholdIterSqDist | | (number) maximum distance where end-effector is considered to have moved during the IK. If its movement is less than this value, the IK assumes that target is not reachable through a better pose and ends IK for that chain. SQUARED Distance. |
| iterations | `15` | (integer) maximum amount of iterations. |
| thresholdTargetSq | `0.00005` | (number) maximum distance where end-effector is considered to have reached the target. SQUARED Distance. |
| debug | `false` | (boolean) display debug information via an instance of [IKHelper](https://github.com/upf-gti/IK-threejs/blob/main/docs/IKHelper.md). |
| debugVisualizationScale | `0.12` | Visualization scale of the IKHelper when debugging is enabled. |
| debugVisibilityFlags | `['SKELETON', 'CONSTRAINTS', 'BONEPOINTS']` | For which kind of items should we display debug information, when enabled. |

#### Events

| Event         | Description |
| ------------- | ----------- |
| solver-loaded | Fired when the solver on the entity has been created. Signals the ik-chains that they can proceed with their instantiation.  |

### `vrm-animation`

This component represents a loaded VRMAnimation on the scene.

Animations should be reused, when possible and defined on the scene or
other convenient entity so that multiple models can refer to them.

Most of the component properties are  optional and needed only when we
need to finetune the animation behavior beyond the default.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| src |  | Model asset reference. Where we load our animation from. |
| index | `0` | .vrma files may contain multiple animations. This index decides which one we want to pick (starting from 0). |
| name | | Name by which we will refer to this animation when using it on the model. Will default to the component id when missing. |
| clampWhenFinished | `false` | Should the animation stop on its last frame? See [AnimationAction.clampWhenFinished](https://threejs.org/docs/#AnimationAction.clampWhenFinished) |
| loop | `LoopRepeat` | Options: `LoopRepeat`, `LoopOnce`, `LoopPingPong`. Specify the looping behavior. See [AnimationAction.loop](https://threejs.org/docs/#AnimationAction.loop) |
| repetitions | `Infinity` | How many times should the animation repeat when looping. See [AnimationAction.repetitions](https://threejs.org/docs/#AnimationAction.repetitions) |
| timescale | `1.0` | How faster/slower should the animation play with respect to its original speed. See [AnimationAction.timeScale](https://threejs.org/docs/#AnimationAction.timeScale) |
| weight | `1.0` | Weight of the animation used when mixing with other animations. See [AnimationAction.weight](https://threejs.org/docs/#AnimationAction.weight) |
| fadeIn | `0` | Time it takes for the animation to fade in when starting. `0` means no fade. |
| fadeOut | `0` | Time it takes for the animation to fade out when stopping. `0` means no fade. |
| excludeBones | `[]` | Array of starndard VRM bones we wish not to be affected by the animation. |
| excludeChildrenOfBones | `[]` | Array of starndard VRM bones whose children we wish not to be affected by the animation. |

#### Events

| Event         | Description |
| ------------- | ----------- |
| model-loaded | Fired when the animation has loaded. Carries a reference to the component in the event detail.  |
| model-error | Fired when the animation fails to load. Carries a reference to the component in the event detail.  |

### `vrm-avatar`

This component represents a full body VRM avatar on the scene.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| src |  | Model asset reference. Where we load our VRM model from. |
| height | `1.6` | Height of the VRM model. |
| head | `a-camera,[camera]` | A selector used to identify the head of this avatar. This entity should be a sibling of the avatar entity. |
| leftHand | `[hand-controls*="left"]` | A selector used to identify the left hand of this avatar. This entity should be a child of the avatar entity. |
| rightHand | `[hand-controls*="right"]` | A selector used to identify the right hand of this avatar. This entity should be a child of the avatar entity. |
| floor | `a-plane` | A selectorAll used to identify the entities that represent the floor of our environment. This is used to simulate feet behavior. Note that this selector will be passed to a raycaster, so it should not be too generic to not impact performance. |

### `vrm-avatar-hand`

This component applies position, rotation of its entity to the hand
bone of the VRM model. It also allows to set gestures, coming either
from a `hand-control` component on the entity itself or another
backend.

One should not use this component directly. It is set up automatically
by the `vrm-avatar` component on `leftHand` and `rightHand` entities.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| hand | `left` | Options: `left` or `right`. Used to find the right bone and animations. |
| gesture | `Open` | Options: `Hold`, `Point`, `Thumb Up`, `Point + Thumb`, `Fist`, `Open`, ``. These are the gestures supported by [hand-controls](https://github.com/aframevr/aframe/blob/v1.8.0/src/components/hand-controls.js#L17-L28), plus the empty gesture to represent "no gesture". |

### `vrm-blink`

This component depends on the `vrm-model` component. It implements
procedurally-generated blinking of the eyes on a VRM model.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| blinkFrequency | `0.25` | Herz frequency of the blinking. |
| blinkDuration | `0.2` | Duration of a single blink. |

### `vrm-lipsync`

This component depends on `vrm-model`. It implements lipsync of the
model mouth from an AudioSource.

One can set the audio source to be coming either from the microphone
or some audio asset. However, it may also be set from a MediaStream
using the javascript API, for instance:

```javascript
  ...
  const entity = document.querySelector('#avatar');
  const targetLipsync = entity.components['vrm-lipsync'];
  targetLipsync.setStream(stream);
  ...
```

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| src | | An audio asset we will lipsync our model to. |
| microphone | `false` | Lipsync the model from te local microphone stream. Mutually exclusive with `src`. |
| profile | `https://cdn.jsdelivr.net/gh/mrxz/wLipSync/example/profile.json` | An asset reference. wLipSync uses profiles that have to be calibrated for optimal lipsync performance. The default uses a profile from the library author, which may or not be enough for you. See [Creating a profile](https://github.com/mrxz/wLipSync#creating-a-profile) to generate your own. |

### `vrm-mirror`

This is a PoC component showcasing how one can transmit the relevant
information coming from their own avatar to a separate avatar that
will do exactly as we do. Used in the [mirror example](../examples/mirror.html).

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| target | | A selector to the avatar that should mirror our movement. |

### `vrm-model`

This component is a specialized GLTF model loader that also allows to
control specific features of VRM.

#### Properties

| Property   | Default   | Description                                                  |
| -----------| ----------| ------------------------------------------------------------ |
| src |  | Model asset reference. Where we load our VRM model from. |
| firstPerson | `false` | Enable VRM first-person view, typically rendered without the head. |
| height | `1.6` | Height of the VRM model. The model will be scaled to match desired height. |
| lookAt | `a-camera,[camera]` | selector telling what should the model look at. |
| expressions | `[]` | flat array of couples `expressionName`, `expressionWeight` that will be applied to the model. The expression must be defined on the model. The [VRM specs](https://github.com/vrm-c/vrm-specification/blob/master/specification/VRMC_vrm-1.0/expressions.md#preset-expressions) perscribe a set of expression every model should provide. |
| animations | `[]` | array of valid animation names that will play on the model, defined either on the model or via other methods, such as the `vrm-animation` component. |
| animationEntities | `a-scene` | selectorAll telling the model where to look when searching for animations. The entity itself is always included. |
| vrmSkinnedMeshName | `vrm-model__humanBones` | Name of the SkinnedMesh we will generate automatically, which will wrap the normalized human bones of the VRM into its skeleton. This can then be used to define portable VRM IK. |
| debugMode | `none` | Options: `none`, `normal`, `litShadeRate`, `uv`. Decides whether to display model debug information. This only applies on meshes using the [MToonMaterial](https://pixiv.github.io/three-vrm/docs/variables/three-vrm.MToonMaterialDebugMode.html). |

#### Events

| Event         | Description |
| ------------- | ----------- |
| model-loaded | Fired when the model has loaded. Carries a reference to the component in the event detail.  |
| model-error | Fired when the model fails to load. Carries a reference to the component in the event detail.  |

## Accessing the underliying API

If you need to implement custom behavior not covered by the here
described systems and components, you can access the underying library
API directly.

### IK

Here are examples of how to access the
[IKSolver](https://github.com/upf-gti/IK-threejs/blob/main/docs/IKSolver.md)
and
[IKHelper](https://github.com/upf-gti/IK-threejs/blob/main/docs/IKHelper.md)
from the components:

#### ik-solver

```javascript
  ...
  const entity = document.querySelector('#my-ik-model');
  const ikSolverComponent = entity.components['ik-solver'];
  const solver = ikSolverComponent.solver;
  const helper = ikSolverComponent.helper;
  ...
```

#### ik-chain

```javascript
  ...
  const entity = document.querySelector('#my-ik-model');
  const ikChainComponent = entity.components['ik-chain__mychain'];
  const solver = ikChainComponent.solverComponent.solver;
  const helper = ikChainComponent.solverComponent.helper;
  ...
```

### VRM

Here is how you can access the
[VRM](https://pixiv.github.io/three-vrm/docs/classes/three-vrm.VRM.html)
instance from the `vrm-model` component:

```javascript
  ...
  const entity = document.querySelector('#my-vrm-model');
  const modelComponent = entity.components['vrm-model'];
  const vrm = modelComponent.vrmData ? modelComponent.vrmData.vrm : null;
  ...
```
