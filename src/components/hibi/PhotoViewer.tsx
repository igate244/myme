// src/components/hibi/PhotoViewer.tsx — 日記の写真を大きく見る（見せ方は PhotoPager。大きい写真はドライブから）
import React from "react";
import { splitPhoto } from "../../domain/photos";
import { driveService } from "../../infrastructure/GoogleDriveService";
import { useLifeStore } from "../../domain/LifeStoreContext";
import PhotoPager from "./PhotoPager";
import { thumbUrl } from "./photoThumbs";
import { resolveRef } from "./uploadQueue";

const fullUrl = async (ref: string): Promise<string> => {
  if (!driveService.isSignedIn) await driveService.signIn();
  return driveService.photoUrl(splitPhoto(resolveRef(ref)).full);
};

const PhotoViewer: React.FC<{ refs: string[]; start: number; onClose: () => void }> = (props) => {
  const store = useLifeStore();
  return <PhotoPager {...props} thumb={(ref) => thumbUrl(store, ref)} full={fullUrl} />;
};

export default PhotoViewer;
