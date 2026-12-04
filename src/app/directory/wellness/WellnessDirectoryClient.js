'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import DirectoryClient from '../DirectoryClient';

export default function WellnessDirectoryClient({ initialBrands, initialTotal }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (!searchParams.get('category')) {
      router.replace('/directory/wellness?category=wellness');
    }
  }, [searchParams, router]);

  return (
    <DirectoryClient
      collectionTitle="Wellness Brands Hiring UGC Creators"
      collectionDescription="Wellness and fitness brands working with UGC creators: creator programs, verified creator contacts, response rates and follower requirements — nano and micro creators welcome."
      initialCategory="Wellness"
      initialBrands={initialBrands}
      initialTotal={initialTotal}
    />
  );
}
