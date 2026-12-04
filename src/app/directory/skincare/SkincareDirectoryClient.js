'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import DirectoryClient from '../DirectoryClient';

/**
 * Skincare Collection Page
 * Pre-filtered brand directory for skincare brands
 * Targets GSC keyword: "skincare pr list" (154 impressions, Position 30.8)
 */
export default function SkincareDirectoryClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    // Set category filter to "Skincare" on mount if not already set
    if (!searchParams.get('category')) {
      router.replace('/directory/skincare?category=skincare');
    }
  }, [searchParams, router]);

  return (
    <DirectoryClient
      collectionTitle="Skincare Brands Hiring UGC Creators"
      collectionDescription="Skincare brands working with UGC creators: creator programs, verified creator contacts and requirements for nano and micro creators."
      initialCategory="Skincare"
    />
  );
}
