import React from 'react';
import { logoImage } from '../../assets/optimized';

const Loader = () => {
  return (
    <div className="flex min-h-[220px] w-full items-center justify-center p-8">
      <img decoding="async"
        src={logoImage}
        alt="MS STORE"
        className="h-24 w-24 object-contain drop-shadow-[0_8px_20px_rgb(var(--color-primary-rgb)/0.28)] sm:h-28 sm:w-28"
      />
    </div>
  );
};

export default Loader;
