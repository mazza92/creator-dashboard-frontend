'use client';

import { useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import DirectoryClient from '../DirectoryClient';

export default function LifestyleDirectoryClient({ initialBrands, initialTotal }) {
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    if (!searchParams.get('category')) {
      router.replace('/directory/lifestyle?category=lifestyle');
    }
  }, [searchParams, router]);

  return (
    <DirectoryClient
      collectionTitle="Lifestyle Brands Hiring UGC Creators"
      collectionDescription="Lifestyle brands working with UGC creators: creator programs, verified creator contacts, response rates and follower requirements for home, travel and lifestyle brands."
      initialCategory="Lifestyle"
      initialBrands={initialBrands}
      initialTotal={initialTotal}
    />
  );
}
