import { FABRIKSolver, CCDIKSolver, IKHelper } from 'ikthree';

if (!window.AFRAME) {
  await import('aframe');
}

window.AFRAME.registerComponent('ik-solver', {
  schema: {
    skinnedMesh: {
      type: 'string',
      default: ''
    },
    type: {
      type: 'string',
      default: 'FABRIKSolver',
      oneOf: ['FABRIKSolver', 'CCDIKSolver']
    },
    constraintsEnabler: {
      type: 'boolean',
      default: true
    },
    thresholdCosAngle: {
      type: 'array',
      default: [-1, 1]
    },
    thresholdAngle: {
      type: 'number'
    },
    thresholdIterSqDist: {
      type: 'number'
    },
    iterations: {
      type: 'number',
      default: 15
    },
    thresholdTargetSq: {
      type: 'number',
      default: 0.00005
    },
    debug: {
      type: 'boolean',
      default: false
    },
    debugVisualizationScale: {
      type: 'number',
      default: 0.12
    },
    debugVisibilityFlags: {
      type: 'array',
      default: ['SKELETON', 'CONSTRAINTS', 'BONEPOINTS']
    }
  },
  events: {
    'model-loaded': function (evt) {
      this.update();
    }
  },
  init: function () {
    this.solver = null;
    this.helper = null;
    this.config = {};
  },
  configureSolver() {
    this.solver?.setConfiguration(this.config);
  },
  configureHelper() {
    this.helper?.setVisibility(this.data.debug);
    this.helper?.setVisibilityFlags(this.debugVisibilityFlags);
    this.helper?.setVisualisationScale(this.data.debugVisualizationScale);
  },
  update: function () {
    const config = this.config;
    config.constraintsEnabler = this.data.constraintsEnabler;
    config.thresholdCosAngle = this.data.thresholdCosAngle;
    config.thresholdAngle = this.data.thresholdAngle;
    config.thresholdIterSqDist = this.data.thresholdIterSqDist;
    config.iterations = this.data.iterations;
    config.thresholdTargetSq = this.data.thresholdTargetSq;

    this.debugVisibilityFlags = 0;
    for (const flag of this.data.debugVisibilityFlags) {
      this.debugVisibilityFlags |= IKHelper.VISIBILITYFLAGS[flag];
    }

    if (!this.solver ||
        this.data.type !== this.oldData.type ||
        this.data.skinnedMesh !== this.oldData.skinnedMesh
       ) {
      this.createSolver();
    }

    this.createHelper();
    this.configureSolver();
    this.configureHelper();
  },
  play: function () {
    for (const id in this.el.components) {
      const component = this.el.components[id];
      if (component.name === 'ik-chain') {
        this.solver?.setChainEnabler(id, component.isPlaying);
      }
    }
  },
  pause: function () {
    this.solver?.setChainEnablerAll(false);
  },
  resetSolver() {
    if (this.solver) {
      for (const chain of this.solver.chains) {
        this.solver.removeChain(chain.name);
      }
      delete this.solver;
    }
  },
  skeletonFromModel() {
    const skinnedMesh = this.data.skinnedMesh;
    let skeleton = null;
    this.el.object3D.traverse((obj) => {
      if (!skeleton &&
          obj.isSkinnedMesh &&
          (skinnedMesh.length === 0 || obj.name === skinnedMesh)
         ) {
        skeleton = obj.skeleton;
      }
    });
    return skeleton;
  },
  createSolver() {
    this.resetSolver();

    if (!this.el.getObject3D('mesh')) {
      return;
    }

    const skeleton = this.skeletonFromModel();
    if (!skeleton || skeleton.bones.length === 0) {
      console.error('No valid skeleton found.');
      return;
    }

    this.solver = this.data.type === 'FABRIKSolver' ?
      new FABRIKSolver(skeleton) : new CCDIKSolver(skeleton);
    this.el.emit('solver-loaded');
  },
  createHelper() {
    this.helper?.setVisibility(false);
    if (!this.data.debug || !this.solver) { return; }
    if (!this.helper) {
      this.helper = new IKHelper();
    }
    const scene = this.el.sceneEl.object3D;
    this.helper.begin(this.solver, scene);
  },
  remove: function () {
    this.helper?.dispose();
    this.resetSolver();
  },
  tick: function (t, dt) {
    this.solver?.update();
    this.helper?.update();
  }
});

window.AFRAME.registerSystem('ik-chain', {
  init: function () {
    this.components = [];

    this.onConstraintChanged = this.onConstraintChanged.bind(this);
    this.el.addEventListener('constraint-changed', this.onConstraintChanged);
  },
  onConstraintChanged(evt) {
    const eventEl = evt.detail.el;
    const eventAttrName = evt.detail.attrName;
    for (const comp of this.components) {
      const el = comp.el;
      const data = comp.data;
      if ((el === eventEl || data.constraintEntities.includes(eventEl)) &&
          data.constraints.includes(eventAttrName)) {
        comp.createChain();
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

window.AFRAME.registerComponent('ik-chain', {
  dependencies: ['ik-solver'],
  multiple: true,
  schema: {
    bones: {
      type: 'array'
    },
    constraintEntities: {
      type: 'selectorAll',
      default: 'a-scene'
    },
    constraints: {
      type: 'array'
    },
    target: {
      type: 'selector'
    }
  },
  events: {
    'solver-loaded': function () {
      this.createChain();
    }
  },
  init: function () {
    this.system.registerMe(this);
    this.chain = [];
    this.constraints = [];

    this.solverComponent = this.el.components['ik-solver'];
  },
  update: function () {
    this.createChain();
  },
  play: function () {
    const solver = this.solverComponent.solver;
    solver?.setChainEnabler(this.attrName, true);
  },
  pause: function () {
    const solver = this.solverComponent.solver;
    solver?.setChainEnabler(this.attrName, false);
  },
  resetChain() {
    const solver = this.solverComponent.solver;
    solver?.removeChain(this.attrName);
    this.chain.length = 0;
    this.constraints.length = 0;
  },
  getConstraintComponents: (function () {
    const elements = [];
    const components = {};
    return function () {
      elements.length = 0;
      elements.push(this.el);
      elements.push(...this.data.constraintEntities);
      for (const id in components) {
        delete components[id];
      }
      for (const el of elements) {
        for (const id in el.components) {
          const component = el.components[id];
          if (component.name === 'ik-constraint') {
            components[id] = component;
          }
        }
      }
      return components;
    };
  })(),
  createChain() {
    const solver = this.solverComponent.solver;
    if (!solver) { return; }

    this.resetChain();

    if (!this.data.target || !this.data.target.object3D) {
      console.error('Specified target is invalid.');
      return;
    }

    const chain = this.chain;

    const skeleton = solver.skeleton;
    for (const boneName of this.data.bones) {
      chain.push(skeleton.bones.findIndex(
        bone => bone.name === boneName
      ));
    }

    if (chain.includes(-1)) {
      console.error('Chain contains invalid bones');
      return;
    }

    const constraints = this.constraints;
    const constraintComponents = this.getConstraintComponents();
    for (const id of this.data.constraints) {
      let spec = null;
      if (id !== 'null') {
        const constraint = constraintComponents[id];
        if (!constraint) {
          console.error('A non-null constraint must be the id of a valid \'ik-constraint\' component.');
          return;
        }
        spec = constraint.spec;
        spec.type = solver instanceof FABRIKSolver ?
          FABRIKSolver.JOINTTYPES[spec.jointType] :
          CCDIKSolver.JOINTTYPES[spec.jointType];
      }
      constraints.push(spec);
    }

    // Use null constraints when no constraint is specified.
    if (constraints.length === 0) {
      for (let i = 0; i < chain.length; i++) {
        constraints.push(null);
      }
    }

    if (chain.length !== constraints.length) {
      console.error('Bones and constraints must have the same length.');
      return;
    }

    solver.createChain(
      chain,
      constraints,
      this.data.target.object3D,
      this.attrName
    );
  },
  remove: function () {
    this.system.unregisterMe(this);
    this.resetChain();
  }
});

window.AFRAME.registerComponent('ik-constraint', {
  multiple: true,
  schema: {
    type: {
      type: 'string',
      oneOf: ['OMNI', 'HINGE', 'BALLSOCKET']
    },
    axis: {
      type: 'vec3'
    },
    min: {
      type: 'number'
    },
    max: {
      type: 'number'
    },
    twist: {
      type: 'array'
    },
    polar: {
      type: 'array'
    },
    azimuth: {
      type: 'array'
    }
  },
  init: function () {
    this.spec = {};
    this.axis = new THREE.Vector3();
  },
  update: function () {
    this.spec = Object.assign(this.spec, this.data);
    this.spec.axis = this.axis.copy(this.spec.axis);
    this.spec.jointType = this.spec.type;
    this.el.emit('constraint-changed', this);
  }
});

//
// Local variables:
//    mode: javascript
//    js-indent-level: 2
//    indent-tabs-mode: nil
// End:
//
