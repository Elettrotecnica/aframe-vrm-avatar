import * as vrm from './vrm-model.js';
import * as lipsync from './vrm-lipsync.js';
import * as ik from './ik-solver.js';

window.AFRAME.registerSystem('vrm-avatar-hand', {
  init: function () {
    this.components = [];

    this.onModelLoaded = this.onModelLoaded.bind(this);
    this.el.addEventListener('model-loaded', this.onModelLoaded);
  },
  onModelLoaded(evt) {
    for (const comp of this.components) {
      if (comp.avatar === evt.target) {
        comp.handBone = comp.getBone();
      }
    }
  },
  registerMe: function (comp) {
    this.components.push(comp);
  },
  unregisterMe: function (comp) {
    const index = this.components.indexOf(comp);
    this.components.splice(index, 1);
  }
});

window.AFRAME.registerComponent('vrm-avatar-hand', {
  schema: {
    hand: {
      type: 'string',
      default: 'left',
      oneOf: ['left', 'right']
    },
    gesture: {
      type: 'string',
      default: 'Open',
      oneOf: [
        'Hold',
	'Point',
	'Thumb Up',
        'Point + Thumb',
	'Fist',
	'Open',
        ''
      ]
    }
  },
  init: function () {
    this.system.registerMe(this);
    this.hand = this.data.hand;
    this.handControls = this.el.components['hand-controls'];

    this.avatar = this.el.parentElement;
    this.modelComponent = this.avatar.components['vrm-model'];
    this.handBone = this.getBone();

    this.oldPosition = this.el.object3D.position.clone();
  },
  update: function () {
    this.animateGesture(this.data.gesture);
  },
  getBone() {
    return this.modelComponent.getBone(`${this.hand}Hand`);
  },
  activate() {
    // We want hands to stay with the model as long as controllers are
    // not involved. As soon as the hands move, they are reparented
    // outside the avatar to be able to apply their tracked
    // position. This is only done at the threejs level, as a-frame
    // does not support reparenting. We use the fact that we move as a
    // signal for reparenting instead of e.g. oncontrollerconnected,
    // because this has to work also when the hands are not actually
    // tracking the controller and just receive their position from
    // e.g. a network backend.
    if (!this.moving) {
      this.moving = this.oldPosition.distanceTo(this.el.object3D.position) !== 0;
      if (this.moving) {
        this.avatar.parentElement.object3D.add(this.el.object3D);
      }
    }
    return this.moving;
  },
  gestureMap: (function () {
    const gestureMap = {
      left: {
        'Hold': 'LeftHandFist',
	'Point': 'LeftHandPoint',
	'Thumb Up': 'LeftHandThumb',
        'Point + Thumb': 'LeftHandPistol',
	'Fist': 'LeftHandFist',
	'Open': 'LeftHandOpen'
      },
      right: {
        'Hold': 'RightHandFist',
	'Point': 'RightHandPoint',
	'Thumb Up': 'RightHandThumb',
        'Point + Thumb': 'RightHandPistol',
	'Fist': 'RightHandFist',
	'Open': 'RightHandOpen'
      }
    };
    return function () {
      return gestureMap[this.hand];
    };
  })(),
  gestureToAnimation(gesture) {
    const gestureMap = this.gestureMap();
    return gestureMap[gesture];
  },
  stopAllAnimations() {
    const modelComponent = this.modelComponent;
    const gestureMap = this.gestureMap();
    for (const gesture in gestureMap) {
      const animation = gestureMap[gesture];
      modelComponent.requireClipAction(animation).stop();
    }
  },
  playAnimation(gesture, lastGesture, reverse) {
    const modelComponent = this.modelComponent;
    if (!modelComponent.vrmData) { return; }
    const toAnimation = this.gestureToAnimation(gesture);
    const toAction = modelComponent.requireClipAction(toAnimation);

    if (reverse) {
      toAction.paused = false;
      toAction.timeScale = -1;
      return;
    }

    // No gesture to gesture.
    if (lastGesture === '') {
      // Play animation.
      this.stopAllAnimations();
      toAction.play();
      return;
    }

    // Animate or crossfade from gesture to gesture.
    toAction.reset();
    toAction.play();
    const fromAnimation = this.gestureToAnimation(lastGesture);
    const fromAction = modelComponent.requireClipAction(fromAnimation);
    fromAction.crossFadeTo(toAction, 0.15, true);
  },
  animateGesture(gesture) {
    const lastGesture = this.gesture;
    if (gesture === lastGesture) {
      return;
    }
    this.lastGesture = lastGesture;
    this.gesture = gesture;
    if (gesture !== '') {
      this.playAnimation(gesture || 'open', lastGesture, false);
      return;
    }
    // If no gesture, then reverse the current gesture back to open pose.
    this.playAnimation(lastGesture, lastGesture, true);
  },
  applyHandRotation: (function () {
    const controllerWorldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    const targetWorldQ = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const rotationOffset = new THREE.Quaternion();
    return function() {
      if (!this.activate()) { return; }
      const hand = this.handBone;
      if (!hand) { return; }
      const controller = this.el.object3D;

      controller.updateMatrixWorld(true);
      hand.parent.updateMatrixWorld(true);

      controller.getWorldQuaternion(controllerWorldQ);
      hand.parent.getWorldQuaternion(parentWorldQ);

      const sign = this.data.hand === 'right' ? 1 : -1;
      euler.x = Math.PI * 0.25;
      euler.y = Math.PI * sign;
      euler.z = Math.PI * 0.5 * sign;

      targetWorldQ
        .copy(controllerWorldQ)
        .multiply(rotationOffset.setFromEuler(euler));

      hand.quaternion
        .copy(parentWorldQ.invert().multiply(targetWorldQ))
        .normalize();
    };
  })(),
  applyHandGesture() {
    if (this.handControls) {
      // We need to store the tracked position into the component data
      // to be able to read it via getAttribute.
      this.data.gesture = this.handControls.gesture ?
        this.handControls.gesture : '';
      this.animateGesture(this.data.gesture);
    }
  },
  tick: function () {
    this.el.object3D.visible = false;
    this.applyHandRotation();
    this.applyHandGesture();
  },
  remove: function () {
    this.system.unregisterMe(this);
  }
});

window.AFRAME.registerSystem('vrm-avatar', {
  init: function () {
    this.el.setAttribute(
      'vrm-hand-gestures',
      ''
    );

    this.el.setAttribute(
      'ik-constraint__left_elbow',
      {
        type: 'HINGE',
        axis: {x: 0, y: 1, z: 0},
        min: Math.PI * 4/6,
        max: Math.PI * 9/6,
        twist: [0, Math.PI * 1/2]
      }
    );
    this.el.setAttribute(
      'ik-constraint__right_elbow',
      {
        type: 'HINGE',
        axis: {x: 0, y: 1, z: 0},
        min: Math.PI * 9/6,
        max: Math.PI * 14/6,
        twist: [0, Math.PI * 1/2]
      }
    );
    this.el.setAttribute(
      'ik-constraint__right_shoulder',
      {
        type: 'BALLSOCKET',
        axis: {x: 0, y: -1, z: 0},
        polar: [0, Math.PI],
        azimuth: [Math.PI * -2/6, Math.PI * 5/6],
        twist: [Math.PI * -9/18, Math.PI * 7/18]
      }
    );
    this.el.setAttribute(
      'ik-constraint__left_shoulder',
      {
        type: 'BALLSOCKET',
        axis: {x: 0, y: 1, z: 0},
        polar: [0, Math.PI],
        azimuth: [Math.PI * 4/6, Math.PI * 11/6],
        twist: [Math.PI * -9/18, Math.PI * 7/18]
      }
    );
    this.el.setAttribute(
      'ik-constraint__hip',
      {
        type: 'HINGE',
        axis: {x: 1, y: 0, z: 0},
        min: Math.PI * 10/24,
        max: Math.PI * 33/24,
        twist: [Math.PI * -1/4, Math.PI * 1/4]
      }
    );
    this.el.setAttribute(
      'ik-constraint__knee',
      {
        type: 'HINGE',
        axis: {x: 1, y: 0, z: 0},
        min: 0,
        max: Math.PI * 23/24,
        twist: [0, 0]
      }
    );
  }
});

window.AFRAME.registerComponent('vrm-avatar', {
  schema: {
    src: {
      type: 'model'
    },
    height: {
      type: 'number',
      default: 1.6
    },
    head: {
      type: 'selector',
      default: 'a-camera,[camera]'
    },
    leftHand: {
      type: 'selector',
      default: '[hand-controls*="left"]'
    },
    rightHand: {
      type: 'selector',
      default: '[hand-controls*="right"]'
    },
    floor: {
      type: 'selectorAll',
      default: 'a-plane'
    }
  },
  events: {
    'model-loaded': function () {
      const modelComponent = this.el.components['vrm-model'];
      this.headBone = modelComponent.getBone('head');
      const vrm = modelComponent.vrmData.vrm;
      vrm.scene.rotation.y = Math.PI;
    }
  },
  init: function () {
    const uuid = `id${this.el.object3D.uuid}`;

    this.position1 = this.el.object3D.position.clone();
    this.position2 = this.el.object3D.position.clone();
    this.stepTime = 0;

    this.head = this.data.head;
    const firstPerson = this.head.matches('a-camera,[camera]');
    this.firstPerson = firstPerson;

    // hand-controls throws a warning when we reparent, so do it only when needed.
    this.leftHand = this.data.leftHand.parentElement === this.el ?
      this.data.leftHand : this.el.appendChild(this.data.leftHand);
    this.rightHand = this.data.rightHand.parentElement === this.el ?
      this.data.rightHand : this.el.appendChild(this.data.rightHand);

    this.feet = this.el.appendChild(
      document.createElement('a-entity')
    );
    this.leftFoot = this.feet.appendChild(
      document.createElement('a-entity')
    );
    this.rightFoot = this.feet.appendChild(
      document.createElement('a-entity')
    );

    if (!firstPerson) {
      this.el.setAttribute(
        'vrm-lipsync', ''
      );
      this.el.setAttribute(
        'vrm-blink', ''
      );
    }

    this.el.setAttribute(
      'ik-solver',
      {
        skinnedMesh: 'vrm-model__humanBones',
        debug: false
      }
    );
    this.el.setAttribute(
      'ik-chain__lefthand',
      {
        target: this.getComputedPropertyValue('leftHand'),
        bones: 'leftHand, leftLowerArm, leftUpperArm',
        constraints: 'null, ik-constraint__left_elbow, ik-constraint__left_shoulder'
      }
    );
    this.el.setAttribute(
      'ik-chain__righthand',
      {
        target: this.getComputedPropertyValue('rightHand'),
        bones: 'rightHand, rightLowerArm, rightUpperArm',
        constraints: 'null, ik-constraint__right_elbow, ik-constraint__right_shoulder'
      }
    );
    this.feet.id = `${uuid}_feet`;
    this.leftFoot.id = `${uuid}_leftfoot`;
    this.rightFoot.id = `${uuid}_rightfoot`;
    this.el.setAttribute(
      'ik-chain__leftfoot',
      {
        target: `#${uuid}_leftfoot`,
        bones: 'leftFoot, leftLowerLeg, leftUpperLeg',
        constraints: 'null, ik-constraint__knee, ik-constraint__hip'
      }
    );
    this.el.setAttribute(
      'ik-chain__rightfoot',
      {
        target: `#${uuid}_rightfoot`,
        bones: 'rightFoot, rightLowerLeg, rightUpperLeg',
        constraints: 'null, ik-constraint__knee, ik-constraint__hip'
      }
    );
    this.feet.setAttribute(
      'raycaster',
      {
        objects: this.getComputedPropertyValue('floor'),
        direction: '0 -1 0',
        origin: '0 2 0',
        showLine: false
      }
    );
  },
  update() {
    const uuid = this.uuid;
    const height = this.data.height;

    const firstPerson = this.firstPerson;

    this.el.setAttribute(
      'vrm-model',
      {
        src: this.data.src,
        height: height,
        firstPerson: firstPerson
      }
    );

    // Avatar hands need the vrm model to be there.
    this.leftHand.setAttribute(
      'vrm-avatar-hand',
      'hand: left;'
    );
    this.rightHand.setAttribute(
      'vrm-avatar-hand',
      'hand: right;'
    );

    const feetOffsetY = height / 17;
    const feetOffsetX = feetOffsetY * (firstPerson ? -1 : 1);
    this.feetOffsetY = feetOffsetY;

    this.leftFoot.object3D.position.set(
      feetOffsetX, 0, 0
    );

    this.rightFoot.object3D.position.set(
      -feetOffsetX, 0, 0
    );

    this.eyesHeight = height * (7.0 / 8);
  },
  getSpeed(dt) {
    const model = this.el.object3D;
    const p1 = this.position1;
    const p2 = this.position2;

    p1.copy(p2);
    p2.copy(model.position);

    p1.y = 0;
    p2.y = 0;

    const d = p1.distanceTo(p2);
    const t = dt / 1000;
    const speed = d / t;

    return speed;
  },
  footPose: (function() {
    const pose = {};
    return function(u, stepLength, lift, stanceRatio) {
      u = ((u % 1) + 1) % 1;

      if (u < stanceRatio) {
        // Stance phase: the foot moves backward relative to the
        // pelvis as the body moves forward.
        const q = u / stanceRatio;
        pose.z = stepLength * (0.5 - q);
        pose.y = 0;
        return pose;
      }

      // Swing phase: the foot moves forward and lifts off the ground
      // in an arc.
      const q = (u - stanceRatio) / (1 - stanceRatio);
      const smooth = q * q * (3 - 2 * q);

      pose.z = stepLength * (smooth - 0.5);
      pose.y = lift * Math.sin(Math.PI * q);
      return pose;
    };
  })(),
  applyHeadPosition() {
    const headset = this.head.object3D;
    const modelPosition = this.el.object3D.position;
    modelPosition.x = headset.position.x;
    modelPosition.y = headset.position.y - this.eyesHeight;
    modelPosition.z = headset.position.z;
  },
  applyHeadRotation: (function () {
    const headsetWorldQ = new THREE.Quaternion();
    const parentWorldQ = new THREE.Quaternion();
    const targetWorldQ = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const rotationOffset = new THREE.Quaternion();
    return function() {
      const head = this.headBone;
      if (!head) { return; }
      const headset = this.head.object3D;

      headset.updateMatrixWorld(true);
      head.parent.updateMatrixWorld(true);

      headset.getWorldQuaternion(headsetWorldQ);
      head.parent.getWorldQuaternion(parentWorldQ);

      euler.y = Math.PI;

      targetWorldQ
        .copy(headsetWorldQ)
        .multiply(rotationOffset.setFromEuler(euler));

      head.quaternion
        .copy(parentWorldQ.invert().multiply(targetWorldQ))
        .normalize();
    };
  })(),
  getFeetFloorY() {
    const rayCaster = this.feet.components['raycaster'];
    const intersectedEls = rayCaster.intersectedEls;
    const feet = this.feet.object3D;
    if (intersectedEls.length === 0) {
      return feet.position.y;
    } else {
      const el = intersectedEls[0];
      const point = rayCaster.getIntersection(el).point;
      feet.position.y = 0;
      const floorY = feet.worldToLocal(point).y + this.feetOffsetY;
      return Math.round(floorY * 100) / 100;
    }
  },
  applyFeetPosition(dt) {
    const speed = Math.round(this.getSpeed(dt) * 100) / 100;

    if (speed === 0) {
      this.stepTime = 0;
      return;
    }

    const leftFootPosition = this.leftFoot.object3D.position;
    const rightFootPosition = this.rightFoot.object3D.position;

    if (speed > 0.1) {
      const height = this.data.height;

      const stepLength = 0.41 * height;
      const lift = 0.035 * height;
      const stanceRatio = 0.6;

      const cycleDuration = (2 * stepLength) / speed;

      const stepTime = this.stepTime += (dt / 1000) / cycleDuration;
      const phase = stepTime % 1 + 0.3;

      const lp = this.footPose(phase, stepLength, lift, stanceRatio);
      leftFootPosition.y = lp.y;
      leftFootPosition.z = lp.z;
      const rp = this.footPose(phase + 0.5, stepLength, lift, stanceRatio);
      rightFootPosition.y = rp.y;
      rightFootPosition.z = rp.z;
    } else {
      leftFootPosition.y = Math.max(leftFootPosition.y - 0.01, 0);
      leftFootPosition.z = Math.max(leftFootPosition.z - 0.01, 0);
      rightFootPosition.y = Math.max(rightFootPosition.y - 0.01, 0);
      rightFootPosition.z = Math.max(rightFootPosition.z - 0.01, 0);
    }

    // Feet always stay at floor 0 and move with the model on XZ.
    const floorY = this.getFeetFloorY();
    this.feet.object3D.position.y = floorY;
  },
  applyBodyRotation: (function () {
    const headToLeftHandVector = new THREE.Vector3();
    const headToRightHandVector = new THREE.Vector3();
    const bodyDirection = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const forward = new THREE.Vector3(0, 0, -1);
    return function (dt) {
      const head = this.head.object3D;
      const leftHand = this.leftHand.object3D;
      const leftHandMoving = this.leftHand.components['vrm-avatar-hand'].moving;
      const rightHand = this.rightHand.object3D;
      const rightHandMoving = this.rightHand.components['vrm-avatar-hand'].moving;
      const model = this.el.object3D;

      // Sum of the normalized directions from the HMD to the motion
      // controllers (on the XZ plane). When we have no hands, or when
      // the direction would end up pointing behind us (e.g. when the
      // hands are both behind our back), fallback to the HMD
      // direction.

      const headOnly = !leftHandMoving || !rightHandMoving;

      if (!headOnly) {
        headToLeftHandVector.copy(leftHand.position).sub(head.position);
        headToRightHandVector.copy(rightHand.position).sub(head.position);
        bodyDirection.copy(headToLeftHandVector).add(headToRightHandVector);
      }

      if (headOnly ||
          bodyDirection.z > 0 ||
          bodyDirection.lengthSq() < 1e-8) {
        const parentWorldQ = quaternion;
        head.getWorldDirection(bodyDirection).negate();
        model.parent.getWorldQuaternion(parentWorldQ);
        bodyDirection.applyQuaternion(parentWorldQ.invert());
      }

      const targetQ = quaternion;
      targetQ.setFromUnitVectors(
        forward,
        bodyDirection.setY(0).normalize()
      );

      model.quaternion.rotateTowards(
        targetQ,
        (Math.PI / 2) * (dt / 1000)
      );
    };
  })(),
  tick: function (t, dt) {
    // Ignore tick bursts e.g. when the scene resumes after losing
    // focus.
    if (dt === 0) { return; }
    this.applyHeadPosition();
    this.applyHeadRotation();
    this.applyBodyRotation(dt);
    this.applyFeetPosition(dt);
  }
});

window.AFRAME.registerComponent('vrm-mirror', {
  dependencies: ['vrm-avatar'],
  schema: {
    target: {
      type: 'selector'
    }
  },
  init: function () {
    this.sourceAvatar = this.el.components['vrm-avatar'];
    this.targetAvatar = this.data.target.components['vrm-avatar'];
  },
  update: function() {
    const targetLipsync = this.data.target.components['vrm-lipsync'];
    navigator.mediaDevices.getUserMedia({audio: true}).then(stream => {
      targetLipsync.setStream(stream);
    });
  },
  tick: function (t, dt) {
    this.targetAvatar.head.object3D.position.copy(
      this.sourceAvatar.head.object3D.position
    );
    this.targetAvatar.head.object3D.quaternion.copy(
      this.sourceAvatar.head.object3D.quaternion
    );
    this.targetAvatar.leftHand.object3D.position.copy(
      this.sourceAvatar.leftHand.object3D.position
    );
    this.targetAvatar.leftHand.object3D.quaternion.copy(
      this.sourceAvatar.leftHand.object3D.quaternion
    );
    this.targetAvatar.rightHand.object3D.position.copy(
      this.sourceAvatar.rightHand.object3D.position
    );
    this.targetAvatar.rightHand.object3D.quaternion.copy(
      this.sourceAvatar.rightHand.object3D.quaternion
    );
    this.targetAvatar.leftHand.setAttribute(
      'vrm-avatar-hand', 'gesture',
      this.sourceAvatar.leftHand.getAttribute('vrm-avatar-hand').gesture
    );
    this.targetAvatar.rightHand.setAttribute(
      'vrm-avatar-hand', 'gesture',
      this.sourceAvatar.rightHand.getAttribute('vrm-avatar-hand').gesture
    );
  }
});

//
// Local variables:
//    mode: javascript
//    js-indent-level: 2
//    indent-tabs-mode: nil
// End:
//
