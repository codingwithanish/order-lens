const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const { Client: MinioClient } = require('minio');
const { logger } = require('../utils/logger');

class StorageService {
  constructor() {
    this.storageType = process.env.STORAGE_TYPE || 'minio';
    
    if (this.storageType === 's3') {
      this.s3Client = new S3Client({
        region: process.env.S3_REGION || process.env.AWS_REGION || 'us-east-1'
      });
      this.bucket = process.env.S3_BUCKET;
    } else {
      this.minioClient = new MinioClient({
        endPoint: process.env.MINIO_ENDPOINT || 'localhost',
        port: parseInt(process.env.MINIO_PORT) || 9000,
        useSSL: process.env.MINIO_USE_SSL === 'true',
        accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
        secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin'
      });
      this.bucket = process.env.MINIO_BUCKET || 'order-lens-docs';
    }
  }

  async initializeBucket() {
    if (this.storageType === 'minio') {
      try {
        const bucketExists = await this.minioClient.bucketExists(this.bucket);
        if (!bucketExists) {
          await this.minioClient.makeBucket(this.bucket, 'us-east-1');
          logger.info(`MinIO bucket ${this.bucket} created`);
        }
      } catch (error) {
        logger.error('Failed to initialize MinIO bucket:', error);
        throw error;
      }
    }
  }

  async uploadFile(buffer, fileName, contentType = 'application/pdf') {
    try {
      const key = `${Date.now()}-${fileName}`;
      
      if (this.storageType === 's3') {
        const command = new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: buffer,
          ContentType: contentType
        });
        
        await this.s3Client.send(command);
        return `https://${this.bucket}.s3.amazonaws.com/${key}`;
      } else {
        await this.minioClient.putObject(this.bucket, key, buffer, buffer.length, {
          'Content-Type': contentType
        });
        
        const url = await this.minioClient.presignedGetObject(this.bucket, key, 24 * 60 * 60);
        return url;
      }
    } catch (error) {
      logger.error('Failed to upload file:', error);
      throw error;
    }
  }

  async getSignedUrl(fileName, expiresIn = 3600) {
    try {
      if (this.storageType === 's3') {
        const command = new GetObjectCommand({
          Bucket: this.bucket,
          Key: fileName
        });
        
        return await getSignedUrl(this.s3Client, command, { expiresIn });
      } else {
        return await this.minioClient.presignedGetObject(this.bucket, fileName, expiresIn);
      }
    } catch (error) {
      logger.error('Failed to generate signed URL:', error);
      throw error;
    }
  }

  async deleteFile(fileName) {
    try {
      if (this.storageType === 's3') {
        const command = new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: fileName
        });
        
        await this.s3Client.send(command);
      } else {
        await this.minioClient.removeObject(this.bucket, fileName);
      }
      
      logger.info(`File ${fileName} deleted successfully`);
    } catch (error) {
      logger.error('Failed to delete file:', error);
      throw error;
    }
  }
}

const storageService = new StorageService();

module.exports = storageService;