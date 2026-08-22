import { createCanvas, loadImage } from 'canvas';
import resemble, { type ResembleResult } from 'resemblejs';
import { v4 as uuid } from 'uuid';
import type { Logger } from 'pino';
import type { AppConfig } from '../../config/env.js';
import type { DiffArtifactRepository } from './diff-artifact-repository.js';

export interface PixelComparisonResult {
  comparisonId: string;
  workflow: 'regression';
  subMode: 'pixel';
  status: 'passed' | 'failed';
  score: { pixelSimilarity: number };
  pixelDiff: {
    mismatchPercentage: number;
    similarityPercentage: number;
    changedPixelCount: number;
    imageDimensions: { baseline: ImageDimensions; current: ImageDimensions; normalized: ImageDimensions };
    diffImageUrl: string;
  };
  thresholds: { pixelPass: number };
  createdAt: string;
}

interface ImageDimensions { width: number; height: number }

export class InvalidImageError extends Error {}

export class PixelComparisonService {
  constructor(
    private readonly config: AppConfig,
    private readonly diffArtifacts: DiffArtifactRepository,
    private readonly logger: Logger,
  ) {}

  async compare(baseline: Buffer, current: Buffer, requestId: string): Promise<PixelComparisonResult> {
    let baselineImage: Awaited<ReturnType<typeof loadImage>>;
    let currentImage: Awaited<ReturnType<typeof loadImage>>;
    try {
      [baselineImage, currentImage] = await Promise.all([loadImage(baseline), loadImage(current)]);
    } catch {
      this.logger.warn({ requestId }, 'pixel.comparison.invalid_image');
      throw new InvalidImageError('One or more uploaded files are not valid images');
    }
    const baselineDimensions = { width: baselineImage.width, height: baselineImage.height };
    const currentDimensions = { width: currentImage.width, height: currentImage.height };
    const normalizedDimensions = {
      width: Math.max(baselineImage.width, currentImage.width),
      height: Math.max(baselineImage.height, currentImage.height),
    };
    const [normalizedBaseline, normalizedCurrent] = [baselineImage, currentImage].map((image) =>
      this.normalizeImage(image, normalizedDimensions),
    );
    const resembleResult = await this.resembleCompare(normalizedBaseline, normalizedCurrent);
    const comparisonId = `rg-${uuid()}`;
    const mismatchPercentage = Number(resembleResult.misMatchPercentage);
    const similarityPercentage = Number((100 - mismatchPercentage).toFixed(2));
    const changedPixelCount = Math.round((mismatchPercentage / 100) * normalizedDimensions.width * normalizedDimensions.height);
    this.diffArtifacts.save({
      comparisonId,
      contentType: 'image/png',
      data: await this.highlightDiff(resembleResult.getBuffer(), resembleResult.diffBounds),
    });
    const result: PixelComparisonResult = {
      comparisonId,
      workflow: 'regression',
      subMode: 'pixel',
      status: similarityPercentage >= this.config.thresholds.pixelPass ? 'passed' : 'failed',
      score: { pixelSimilarity: similarityPercentage },
      pixelDiff: {
        mismatchPercentage,
        similarityPercentage,
        changedPixelCount,
        imageDimensions: { baseline: baselineDimensions, current: currentDimensions, normalized: normalizedDimensions },
        diffImageUrl: `/api/${this.config.apiVersion}/reports/${comparisonId}/diff-image`,
      },
      thresholds: { pixelPass: this.config.thresholds.pixelPass },
      createdAt: new Date().toISOString(),
    };
    this.logger.info({ requestId, comparisonId, mismatchPercentage, similarityPercentage }, 'pixel.comparison.completed');
    return result;
  }

  private normalizeImage(image: Awaited<ReturnType<typeof loadImage>>, dimensions: ImageDimensions): Buffer {
    const canvas = createCanvas(dimensions.width, dimensions.height);
    const context = canvas.getContext('2d');
    context.clearRect(0, 0, dimensions.width, dimensions.height);
    context.drawImage(image, 0, 0);
    return canvas.toBuffer('image/png');
  }

  private resembleCompare(baseline: Buffer, current: Buffer): Promise<ResembleResult> {
    return new Promise((resolve, reject) => {
      resemble.compare(baseline, current, { output: { errorColor: { red: 255, green: 0, blue: 255 }, errorType: 'flat' } }, (error, result) => {
        if (error) reject(error);
        else resolve(result);
      });
    });
  }

  private async highlightDiff(diff: Buffer, bounds: ResembleResult['diffBounds']): Promise<Buffer> {
    const image = await loadImage(diff);
    const canvas = createCanvas(image.width, image.height);
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0);
    if (Number.isFinite(bounds.left) && Number.isFinite(bounds.top) && bounds.right >= bounds.left && bounds.bottom >= bounds.top) {
      context.strokeStyle = '#ff0000';
      context.lineWidth = 2;
      context.strokeRect(bounds.left, bounds.top, bounds.right - bounds.left + 1, bounds.bottom - bounds.top + 1);
    }
    return canvas.toBuffer('image/png');
  }
}
