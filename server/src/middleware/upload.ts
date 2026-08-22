import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { extname } from "node:path";
import multer from "multer";
import type { AppConfig } from "../config/env.js";
import { ApiError } from "./error-handler.js";

export function createImageUpload(config: AppConfig) {
  const tempDirectory = join(process.cwd(), "temp");
  mkdirSync(tempDirectory, { recursive: true });
  return multer({
    storage: multer.diskStorage({ destination: tempDirectory }),
    limits: { fileSize: config.uploads.maxImageSizeBytes },
    fileFilter: (_request, file, callback) => {
      const allowedExtensions = new Set([".png", ".jpg", ".jpeg"]);
      if (
        !config.uploads.allowedImageTypes.includes(file.mimetype) ||
        !allowedExtensions.has(extname(file.originalname).toLowerCase())
      ) {
        callback(
          new ApiError(
            415,
            "UNSUPPORTED_MEDIA_TYPE",
            "Unsupported image MIME type",
          ),
        );
        return;
      }
      callback(null, true);
    },
  });
}
