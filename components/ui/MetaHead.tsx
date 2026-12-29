import React from 'react';
import Head from 'next/head';
import { SITE_URL } from '../../lib/constants';
import { Word } from '../../types/types';

interface MetaHeadProps {
  selectedWord: Word | null;
}

const MetaHead: React.FC<MetaHeadProps> = ({ selectedWord }) => {
  const siteName = 'Etimoloji Haritası';
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || SITE_URL;
  const defaultDesc = 'Türkçe kelimelerin kökenlerini coğrafi ve tarihsel bir bağlamda keşfetmenizi sağlayan interaktif harita.';

  const title = selectedWord 
    ? `${selectedWord.word} - ${siteName}` 
    : siteName;

  const description = selectedWord
    ? `"${selectedWord.word}" kelimesinin kökeni: ${selectedWord.originLanguage}. ${selectedWord.period} döneminde dilimize girmiştir. Detaylar için tıklayın.`
    : defaultDesc;


  return (
    <Head>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <link rel="icon" href="/favicon.ico" sizes="32x32" />
      <link rel="icon" href="/icon.svg" type="image/svg+xml" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" />

      <meta property="og:type" content="website" />
      <meta property="og:url" content={baseUrl} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:site_name" content={siteName} />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:url" content={baseUrl} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
    </Head>
  );
};

export default React.memo(MetaHead);