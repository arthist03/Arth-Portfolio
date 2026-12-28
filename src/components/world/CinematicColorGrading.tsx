import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export interface ColorGradePreset {
  contrast: number;
  saturation: number;
  exposure: number;
  vignette: number;
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
}

const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.1 },
    uExposure: { value: 1.0 },
    uVignette: { value: 0.16 },
    uShadowTint: { value: new THREE.Vector3(0.96, 0.98, 1.04) },
    uHighlightTint: { value: new THREE.Vector3(1.03, 1.01, 0.98) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uSaturation;
    uniform float uExposure;
    uniform float uVignette;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(vec3(0.0), texel.rgb * uExposure);

      // Split-tone lift/gain in linear space before ACES OutputPass
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowWeight = 1.0 - smoothstep(0.0, 0.45, lum);
      float highWeight = smoothstep(0.35, 1.25, lum);
      col *= mix(vec3(1.0), uShadowTint, shadowWeight * 0.65);
      col *= mix(vec3(1.0), uHighlightTint, highWeight * 0.55);

      // Filmic vibrance / saturation preservation
      float newLum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(newLum), col, uSaturation);

      // Pivot midtone contrast cleanly in log-like curve
      float pivot = 0.18;
      col = max(vec3(0.0), (col - pivot) * uContrast + pivot);

      // Subtle optical edge vignette
      vec2 centered = vUv - 0.5;
      float dist2 = dot(centered, centered);
      float vig = clamp(1.0 - dist2 * uVignette * 2.2, 0.65, 1.0);
      col *= vig;

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export interface CinematicColorGradingProps {
  preset: ColorGradePreset;
  enabled?: boolean;
}

export const CinematicColorGrading: React.FC<CinematicColorGradingProps> = ({
  preset,
  enabled = true,
}) => {
  const { gl, scene, camera, size } = useThree();

  const { composer, gradePass } = useMemo(() => {
    const initialSize = gl.getSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(
      Math.max(2, initialSize.width),
      Math.max(2, initialSize.height),
      {
        type: THREE.HalfFloatType,
        samples: 0,
      }
    );
    const comp = new EffectComposer(gl, rt);
    const renderPass = new RenderPass(scene, camera);
    const shaderPass = new ShaderPass(ColorGradingShader);
    const outputPass = new OutputPass();

    comp.addPass(renderPass);
    comp.addPass(shaderPass);
    comp.addPass(outputPass);

    return { composer: comp, gradePass: shaderPass };
  }, [gl, scene, camera]);

  useEffect(() => {
    if (!enabled) return;
    composer.setPixelRatio(gl.getPixelRatio());
    composer.setSize(size.width, size.height);
  }, [composer, gl, size.width, size.height, enabled]);

  useEffect(() => {
    gradePass.uniforms.uContrast.value = preset.contrast;
    gradePass.uniforms.uSaturation.value = preset.saturation;
    gradePass.uniforms.uExposure.value = preset.exposure;
    gradePass.uniforms.uVignette.value = preset.vignette;
    (gradePass.uniforms.uShadowTint.value as THREE.Vector3).set(...preset.shadowTint);
    (gradePass.uniforms.uHighlightTint.value as THREE.Vector3).set(...preset.highlightTint);
  }, [gradePass, preset]);

  useEffect(() => {
    return () => {
      composer.renderTarget1.dispose();
      composer.renderTarget2.dispose();
      composer.dispose();
    };
  }, [composer]);

  useFrame(() => {
    if (!enabled) return;
    composer.render();
  }, 1);

  return null;
};
