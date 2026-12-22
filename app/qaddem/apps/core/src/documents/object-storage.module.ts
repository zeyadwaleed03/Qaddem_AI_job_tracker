import { Module } from "@nestjs/common";
import { LocalObjectStorage } from "./local-object-storage";

@Module({ providers: [LocalObjectStorage], exports: [LocalObjectStorage] })
export class ObjectStorageModule {}
