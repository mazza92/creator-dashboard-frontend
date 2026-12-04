'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import DirectoryClient from '../DirectoryClient';

export default function BeautyDirectoryClient({ initialBrands, initialTotal }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (!searchParams.get('category')) {
      router.replace('/directory/beauty?category=beauty');
    }
  }, [searchParams, router]);

  return (
    <DirectoryClient
      collectionTitle="Beauty Brands Hiring UGC Creators"
      collectionDescription="Beauty brands working with UGC creators: paid UGC, gifted collabs and creator programs, with verified creator contacts, response rates and follower requirements for 100+ brands — nano and micro creators welcome."
      initialCategory="Beauty"
      initialBrands={initialBrands}
      initialTotal={initialTotal}
    />
  );
}
