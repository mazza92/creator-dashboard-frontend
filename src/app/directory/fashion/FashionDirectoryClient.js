'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import DirectoryClient from '../DirectoryClient';

export default function FashionDirectoryClient({ initialBrands, initialTotal }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (!searchParams.get('category')) {
      router.replace('/directory/fashion?category=fashion');
    }
  }, [searchParams, router]);

  return (
    <DirectoryClient
      collectionTitle="Fashion Brands Hiring UGC Creators"
      collectionDescription="Fashion brands working with UGC creators: creator programs, verified creator contacts, response rates and follower requirements — micro and nano creators welcome."
      initialCategory="Fashion"
      initialBrands={initialBrands}
      initialTotal={initialTotal}
    />
  );
}
