import * as vrm from './vrm-model.js';
import { createWLipSyncNode } from 'wlipsync';

window.AFRAME.registerSystem('vrm-lipsync', {
  init: function () {
    this.components = [];

    this.onClick = this.onClick.bind(this);
    window.addEventListener('click', this.onClick);
  },
  async onClick() {
    for (const comp of this.components) {
      comp.update();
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

window.AFRAME.registerComponent('vrm-lipsync', {
  dependencies: ['vrm-model'],
  schema: {
    src: {
      type: 'audio'
    },
    microphone: {
      type: 'boolean',
      default: false
    },
    profile: {
      type: 'asset',
      default: 'https://cdn.jsdelivr.net/gh/mrxz/wLipSync/example/profile.json'
    }
  },
  init: function () {
    this.system.registerMe(this);
    this.modelComponent = this.el.components['vrm-model'];
    this.node = null;
    this.audioContext = new window.AudioContext();
  },
  async requireNode() {
    this.node?.disconnect();
    const profile = await fetch(this.data.profile).then(resp => resp.json());
    this.node = await createWLipSyncNode(this.audioContext, profile);
  },
  async update() {
    this.audioContext.resume();

    let source = null;
    if (this.data.src) {
      const arrayBuffer = await fetch(this.data.src).
            then(resp => resp.arrayBuffer());
      const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
      source = this.audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.start();
    } else if (this.data.microphone) {
      source = this.audioContext.createMediaStreamSource(
        await navigator.mediaDevices.getUserMedia({audio: true})
      );
    }

    if (source) {
      await this.requireNode();
      source.connect(this.node);
    }
  },
  async setStream(stream) {
    await this.requireNode();
    this.audioContext.createMediaStreamSource(stream).connect(this.node);
  },
  remove: function () {
    this.system.unregisterMe(this);
    this.node?.disconnect();
  },
  tick: function () {
    const node = this.node;
    const vrmData = this.modelComponent.vrmData;
    if (!node || !vrmData) { return; }

    const vrm = vrmData.vrm;

    for (const key in node.weights) {
      // Apply detected phoneme weights to corresponding expressions
      // (blend shapes)
      const weight = node.weights[key] * node.volume;

      switch(key) {
      case 'A':
        vrm.expressionManager.setValue('aa', weight);
        break;
      case 'O':
        vrm.expressionManager.setValue('oh', weight);
        break;
      case 'E':
        vrm.expressionManager.setValue('ee', weight);
        break;
      case 'U':
        vrm.expressionManager.setValue('ou', weight);
        break;
      case 'I':
        vrm.expressionManager.setValue('ih', weight);
        break;
      }
    }
  }
});

//
// Local variables:
//    mode: javascript
//    js-indent-level: 2
//    indent-tabs-mode: nil
// End:
//
