interface BrandLogoProps {
  collapsed?: boolean;
  size?: 'md' | 'lg';
  lightText?: boolean;
}

export default function BrandLogo({
  collapsed = false,
  size = 'md',
  lightText = false,
}: BrandLogoProps) {
  if (collapsed) {
    return (
      <div
        aria-label="FirstGear"
        className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF7E6] p-1 shadow-xs select-none"
      >
        <img
          src="/images/firstgear-logo.png"
          alt="FirstGear"
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  const heightClass = size === 'lg' ? 'h-12 sm:h-14' : 'h-9 sm:h-10';

  if (lightText) {
    return (
      <div className="inline-flex items-center rounded-xl bg-[#FFF7E6] px-2.5 py-1 shadow-xs select-none">
        <img
          src="/images/firstgear-logo.png"
          alt="FirstGear"
          className={`${heightClass} w-auto object-contain`}
        />
      </div>
    );
  }

  return (
    <div className="inline-flex items-center select-none">
      <img
        src="/images/firstgear-logo.png"
        alt="FirstGear"
        className={`${heightClass} w-auto object-contain`}
      />
    </div>
  );
}
