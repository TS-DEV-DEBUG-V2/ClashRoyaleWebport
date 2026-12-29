// Title-screen credit, drawn into the game's own WebGL canvas (no HTML/CSS overlay):
// the text is rasterised once with the game's font (ui/fonts/pt-bananasplit.ttf, the
// "Play" lettering) into a texture and drawn as a quad after each game frame, only
// while the title screen's music is the current track.
(() => {
  const TEXT = 'Port by TS (pls @) !!';
  const FONT_FILE = '/assets/res_output/ui/fonts/pt-bananasplit.ttf';
  const IS_TITLE = name => /music_menu_loop/.test(name || '');
  // target box in the 720x1280 drawing buffer: the strip right of the settings button
  const BOX = {x0: 128, x1: 704, cy: 1218, h: 84};

  window.TitleCredit = {
    async init(M, J, canvas) {
      const g = M.GL.currentContext.GLctx;
      // ---- font from the game's files
      // title_font.ttf is the same font rebuilt with fontTools (ASCII subset, hinting
      // stripped): browsers' font sanitiser rejects the original file's glyph programs
      let family = 'sans-serif';
      for (const src of [() => fetch('title_font.ttf').then(r => r.arrayBuffer()), () => M.FS.readFile(FONT_FILE)]) {
        try {
          const face = new FontFace('CCFBananaSplit', await src());
          await face.load();
          document.fonts.add(face);
          family = 'CCFBananaSplit';
          break;
        } catch (e) { console.warn('[credit] font:', e); }
      }

      // ---- rasterise once
      const W = 1152, H = 168;
      const oc = new OffscreenCanvas(W, H);
      const c2 = oc.getContext('2d');
      let size = 120;
      const font = s => `${s}px "${family}"`;
      c2.font = font(size);
      while (size > 20 && c2.measureText(TEXT).width > W - 40) { size -= 2; c2.font = font(size); }
      c2.textAlign = 'center'; c2.textBaseline = 'middle';
      c2.lineJoin = 'round';
      const x = W / 2, y = H / 2 + size * 0.04;
      c2.fillStyle = 'rgba(40,10,60,.55)';                   // soft drop shadow
      c2.fillText(TEXT, x + 4, y + 7);
      c2.strokeStyle = '#4b1a74'; c2.lineWidth = size * 0.16;  // game-style outline
      c2.strokeText(TEXT, x, y);
      const grad = c2.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(1, '#ffe9fb');
      c2.fillStyle = grad;
      c2.fillText(TEXT, x, y);
      const textW = Math.min(W, c2.measureText(TEXT).width + size * 0.3);

      // ---- GL resources (own VAO/buffer/program; the game's state is saved and restored)
      const sh = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return s; };
      const prog = g.createProgram();
      g.attachShader(prog, sh(g.VERTEX_SHADER, `#version 300 es
        in vec2 p; uniform vec4 r; uniform vec4 u; out vec2 v;
        void main() { v = vec2(mix(u.x, u.z, p.x), mix(u.w, u.y, p.y));
                      gl_Position = vec4(mix(r.x, r.z, p.x), mix(r.y, r.w, p.y), 0.0, 1.0); }`));
      g.attachShader(prog, sh(g.FRAGMENT_SHADER, `#version 300 es
        precision mediump float; in vec2 v; uniform sampler2D s; uniform float a; out vec4 o;
        void main() { o = texture(s, v) * a; }`));
      g.bindAttribLocation(prog, 0, 'p');
      g.linkProgram(prog);
      if (!g.getProgramParameter(prog, g.LINK_STATUS)) { console.warn('[credit] shader:', g.getProgramInfoLog(prog)); return; }
      const uR = g.getUniformLocation(prog, 'r'), uU = g.getUniformLocation(prog, 'u'),
            uA = g.getUniformLocation(prog, 'a'), uS = g.getUniformLocation(prog, 's');

      const save = () => {
        const s = {
          prog: g.getParameter(g.CURRENT_PROGRAM), vao: g.getParameter(g.VERTEX_ARRAY_BINDING),
          abuf: g.getParameter(g.ARRAY_BUFFER_BINDING), fb: g.getParameter(g.DRAW_FRAMEBUFFER_BINDING),
          unit: g.getParameter(g.ACTIVE_TEXTURE), vp: g.getParameter(g.VIEWPORT),
          blend: g.isEnabled(g.BLEND), depth: g.isEnabled(g.DEPTH_TEST), stencil: g.isEnabled(g.STENCIL_TEST),
          scissor: g.isEnabled(g.SCISSOR_TEST), cull: g.isEnabled(g.CULL_FACE),
          bs: [g.getParameter(g.BLEND_SRC_RGB), g.getParameter(g.BLEND_DST_RGB), g.getParameter(g.BLEND_SRC_ALPHA), g.getParameter(g.BLEND_DST_ALPHA)],
          be: [g.getParameter(g.BLEND_EQUATION_RGB), g.getParameter(g.BLEND_EQUATION_ALPHA)],
          cm: g.getParameter(g.COLOR_WRITEMASK), dm: g.getParameter(g.DEPTH_WRITEMASK),
          upm: g.getParameter(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL), ufy: g.getParameter(g.UNPACK_FLIP_Y_WEBGL),
          ual: g.getParameter(g.UNPACK_ALIGNMENT), urow: g.getParameter(g.UNPACK_ROW_LENGTH),
          ubuf: g.getParameter(g.PIXEL_UNPACK_BUFFER_BINDING),
        };
        g.activeTexture(g.TEXTURE0);
        s.tex = g.getParameter(g.TEXTURE_BINDING_2D);
        s.smp = g.getParameter(g.SAMPLER_BINDING);
        return s;
      };
      const restore = s => {
        g.bindTexture(g.TEXTURE_2D, s.tex); g.bindSampler(0, s.smp); g.activeTexture(s.unit);
        g.useProgram(s.prog); g.bindVertexArray(s.vao); g.bindBuffer(g.ARRAY_BUFFER, s.abuf);
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER, s.fb); g.viewport(s.vp[0], s.vp[1], s.vp[2], s.vp[3]);
        const en = (cap, on) => on ? g.enable(cap) : g.disable(cap);
        en(g.BLEND, s.blend); en(g.DEPTH_TEST, s.depth); en(g.STENCIL_TEST, s.stencil); en(g.SCISSOR_TEST, s.scissor); en(g.CULL_FACE, s.cull);
        g.blendFuncSeparate(s.bs[0], s.bs[1], s.bs[2], s.bs[3]); g.blendEquationSeparate(s.be[0], s.be[1]);
        g.colorMask(s.cm[0], s.cm[1], s.cm[2], s.cm[3]); g.depthMask(s.dm);
        g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, s.upm); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, s.ufy);
        g.pixelStorei(g.UNPACK_ALIGNMENT, s.ual); g.pixelStorei(g.UNPACK_ROW_LENGTH, s.urow);
        g.bindBuffer(g.PIXEL_UNPACK_BUFFER, s.ubuf);
      };

      const st0 = save();
      const vao = g.createVertexArray();
      g.bindVertexArray(vao);
      const vbo = g.createBuffer();
      g.bindBuffer(g.ARRAY_BUFFER, vbo);
      g.bufferData(g.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), g.STATIC_DRAW);
      g.enableVertexAttribArray(0);
      g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
      const tex = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, tex);
      g.bindSampler(0, null);
      g.bindBuffer(g.PIXEL_UNPACK_BUFFER, null);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
      g.pixelStorei(g.UNPACK_ALIGNMENT, 4); g.pixelStorei(g.UNPACK_ROW_LENGTH, 0);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, oc.transferToImageBitmap());
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
      restore(st0);

      // destination: keep the text's aspect inside BOX, left-aligned next to the settings button
      const boxW = BOX.x1 - BOX.x0;
      const scale = Math.min(boxW / textW, BOX.h / (H * 0.62));
      const dw = textW * scale, dh = H * scale;
      const px0 = BOX.x0 + (boxW - dw) / 2, py0 = BOX.cy - dh / 2;
      const cw = canvas.width, chh = canvas.height;
      const ndc = [px0 / cw * 2 - 1, 1 - (py0 + dh) / chh * 2, (px0 + dw) / cw * 2 - 1, 1 - py0 / chh * 2];
      const u0 = (W - textW) / 2 / W, u1 = 1 - u0;

      let alpha = 0, last = 0;
      J.afterStep = now => {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now;
        const target = IS_TITLE(J.musicTrack) ? 1 : 0;
        alpha += Math.sign(target - alpha) * Math.min(Math.abs(target - alpha), dt * 4);
        if (alpha <= 0.001) return;
        const s = save();
        g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null);
        g.viewport(0, 0, cw, chh);
        g.useProgram(prog);
        g.bindVertexArray(vao);
        g.activeTexture(g.TEXTURE0);
        g.bindTexture(g.TEXTURE_2D, tex);
        g.bindSampler(0, null);
        g.disable(g.DEPTH_TEST); g.disable(g.STENCIL_TEST); g.disable(g.SCISSOR_TEST); g.disable(g.CULL_FACE);
        g.enable(g.BLEND);
        g.blendFuncSeparate(g.ONE, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA);
        g.blendEquationSeparate(g.FUNC_ADD, g.FUNC_ADD);
        g.colorMask(true, true, true, true);
        g.uniform4f(uR, ndc[0], ndc[1], ndc[2], ndc[3]);
        g.uniform4f(uU, u0, 0, u1, 1);
        g.uniform1f(uA, alpha);
        g.uniform1i(uS, 0);
        g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
        restore(s);
      };
    },
  };
})();
