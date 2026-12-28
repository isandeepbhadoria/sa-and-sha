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

      <div className="grid grid-cols-3 sm:grid-cols-6 gap-5 sm:gap-6">
        {SIZES.map((size) => (
          <button
            key={size}
            type="button"
            onClick={() => navigate(`/shop/all?size=${encodeURIComponent(size)}`)}
            id={`size-tile-${size.toLowerCase()}`}
            className="group flex flex-col items-center gap-2 cursor-pointer"
          >
            <span className="font-serif text-2xl sm:text-3xl font-bold text-[#2A211C] group-hover:text-[#B08D57] transition-colors">
              {size}
            </span>
            <span className="h-0.5 w-8 bg-[#B08D57] rounded-full group-hover:w-10 transition-all" />
          </button>
        ))}
      </div>
    </section>
  );
};
