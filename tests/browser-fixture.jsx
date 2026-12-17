import React from 'react';
import { createRoot } from 'react-dom/client';
import { PrivateImage } from '../src/components/ui/PrivateAsset';
export const mountPrivateReceipt = (src) => {
  const element = document.createElement('div');
  element.id = 'security-private-receipt'; document.body.appendChild(element);
  createRoot(element).render(<PrivateImage src={src} alt="private fixture" />);
};
