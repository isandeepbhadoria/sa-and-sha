import React from "react";
import { useNavigate } from "react-router-dom";

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

export const ShopBySize: React.FC = () => {
  const navigate = useNavigate();

  return (
    <section className="max-w-7xl mx-auto px-4 md:px-6">
      <div className="text-center max-w-2xl mx-auto mb-10">
        <span className="text-xs font-sans font-bold tracking-[0.25em] text-[#C98A82] uppercase">Find Your Fit</span>
        <h2 className="font-serif text-2xl md:text-3xl font-bold text-[#2A211C] mt-2">Shop by Size</h2>
        <p className="font-sans text-xs md:text-sm text-[#2A211C]/65 mt-2">
          From XS to XXL, find the size that's made for you.
        </p>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 sm:gap-4">
        {SIZES.map((size, index) => (
          <button
            key={size}
            type="button"
            onClick={() => navigate(`/shop/all?size=${encodeURIComponent(size)}`)}
            id={`size-tile-${size.toLowerCase()}`}
            className="group flex flex-col items-center cursor-pointer"
          >
            {/* Hook: pin, connector, and hanging rod */}
            <span className="h-2 w-2 rounded-full bg-[#2A211C]/70" />
            <span className="h-3 w-px bg-[#2A211C]/30" />
            <span className="h-[3px] w-10 rounded-full bg-[#B08D57]" />

            <div
              className="tag-sway mt-1 w-full rounded-xl border border-[#E5D2BC] bg-white shadow-sm group-hover:shadow-md group-hover:scale-105 transition-[box-shadow,transform] duration-300 py-5 px-2 flex flex-col items-center"
              style={{ animationDelay: `${index * 0.25}s` }}
            >
              <span className="h-0.5 w-6 rounded-full bg-[#E5D2BC]" />
              <span className="font-serif text-xl sm:text-2xl font-bold text-[#2A211C] mt-2 group-hover:text-[#B08D57] transition-colors">
                {size}
              </span>
              <span className="mt-2 h-0.5 w-6 bg-[#B08D57] rounded-full" />
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
