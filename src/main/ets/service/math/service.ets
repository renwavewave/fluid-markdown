// Copyright 2025 The FluidMarkdown Authors. All rights reserved.
// Use of this source code is governed by a Apache 2.0 license that can be
// found in the LICENSE file.

import { Plugin } from '../../engine/plugin';
import { EService, Service } from '../../engine/service';
import Image from '@ohos.multimedia.image';
import { getLatex, initLatex } from 'liblatexentry.so';
import { image } from '@kit.ImageKit';
import { log } from '../../util';

/**
 * External math renderer type.
 * When set, MathService will call this instead of the native liblatexentry.so.
 * The caller receives the raw LaTeX content and should return an ImageSource.
 */
export type MathRenderer = (request: IMathServiceRequest) => Promise<IMathServiceResponse>;

export class MathService extends Service {
  readonly type: EService = EService.Math;
  private store: Map<string, Image.ImageSource> = new Map();
  private isResLoaded: boolean = false;
  private externalRenderer?: MathRenderer;

  add<T extends Plugin>(_plugin: T): void {}

  /**
   * Set an external renderer to override the native LaTeX rendering.
   * Pass undefined to restore the default native renderer.
   */
  setRenderer(renderer?: MathRenderer): void {
    this.externalRenderer = renderer;
  }

  private cacheKey(request: IMathServiceRequest): string {
    return `${request.hash}_${request.fontSize}_${request.fontColor}_${request.backgroundColor}`;
  }

  private loadRes() {
    if (!this.isResLoaded) {
      const context = this.engine?.deref()?.ctx?.ctx?.getHostContext()
      initLatex(context ? context.resourceDir + "/res" : "")
      this.isResLoaded = true
    }
  }

  cache(request: IMathServiceRequest): Image.ImageSource | undefined {
    return this.store.get(this.cacheKey(request));
  }

  async generate(request: IMathServiceRequest): Promise<IMathServiceResponse> {
    // 优先使用外部渲染器
    if (this.externalRenderer) {
      try {
        const response = await this.externalRenderer(request);
        if (response.success && response.image) {
          this.store.set(this.cacheKey(request), response.image);
        }
        return response;
      } catch (e) {
        log.w(`MathService external renderer failed: ${e}, content: ${request.content}`);
        // fall through to native renderer
      }
    }

    // fallback: native liblatexentry.so
    this.loadRes()

    let response: IMathServiceResponse = {
      success: false,
    }

    try {
      let buf: ArrayBuffer = getLatex(request.content, 2000, request.fontSize, 10.0, request.fontColor)
      let imageSource = image.createImageSource(buf)

      this.store.set(this.cacheKey(request), imageSource);

      response.image = imageSource
      response.success = true
    } catch (e) {
      response.errorMessage = `${e}`
      log.w(`MathService generate failed: ${e}, content: ${request.content}`)
    }

    return response
  }
}

export interface IMathServiceRequest {
  content: string;
  hash?: string;
  fontSize?: number;   //  px
  fontColor?: number;
  backgroundColor?: number;
}

export interface IMathServiceResponse {
  success: boolean;
  image?: Image.ImageSource;
  errorMessage?: string;
}
