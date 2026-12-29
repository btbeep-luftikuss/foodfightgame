// The glow on High (bloom), without the two extra trips over the whole screen (0.98). three.js draws the finished
// glow over the full-size smoothed picture (four samples a point, sixteen bits a colour), has that smoothed again,
// and only then turns it into screen colours. Here the glow stays in its own half-size picture and is added in that
// last step: the same sum, one pass instead of two and one smoothing instead of two.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export class Glow extends UnrealBloomPass {
  render(renderer, writeBuffer, readBuffer) { // (as three.js's own, up to the last step)
    const Q = this._fsQuad, auto = renderer.autoClear;
    renderer.autoClear = false;
    const pass = (mat, to) => { Q.material = mat; renderer.setRenderTarget(to); renderer.clear(true, false, false); Q.render(renderer); };
    this.highPassUniforms.tDiffuse.value = readBuffer.texture; this.highPassUniforms.luminosityThreshold.value = this.threshold;
    pass(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i], u = m.uniforms, H = this.renderTargetsHorizontal[i], V = this.renderTargetsVertical[i];
      u.colorTexture.value = from.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; pass(m, H);
      u.colorTexture.value = H.texture; u.direction.value = UnrealBloomPass.BlurDirectionY; pass(m, V);
      from = V;
    }
    const c = this.compositeMaterial.uniforms;
    c.bloomStrength.value = this.strength; c.bloomRadius.value = this.radius; c.bloomTintColors.value = this.bloomTintColors;
    pass(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    renderer.autoClear = auto;
  }
  get picture() { return this.renderTargetsHorizontal[0].texture; }
}

// The last step: the picture plus its glow, then the colour curve and screen colours as three.js does them.
export class GlowOutput extends OutputPass {
  constructor(glow) {
    super();
    this.glow = glow; this.uniforms.tGlow = { value: null };
    const m = this.material, line = 'gl_FragColor = texture2D( tDiffuse, vUv );';
    if (!m.fragmentShader.includes(line)) console.warn('glow: three.js has changed');
    m.fragmentShader = m.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;\n\t\tuniform sampler2D tGlow;').replace(line, `${line}\n\t\t\tgl_FragColor.rgb += texture2D( tGlow, vUv ).rgb;`);
  }
  render(renderer, writeBuffer, readBuffer) {
    this.uniforms.tGlow.value = this.glow.picture;
    super.render(renderer, writeBuffer, readBuffer);
  }
}
