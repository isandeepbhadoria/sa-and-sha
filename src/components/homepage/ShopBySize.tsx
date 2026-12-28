import React from "react";
import { useNavigate } from "react-router-dom";

const SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

export const ShopBySize: React.FC = () => {
  const navigate = useNavigate();

  return (
    <section className="max-w-7xl mx-auto px-4 md:px-6">
      <div className="relative">
        <div className="mx-auto max-w-md rounded-xl bg-[#F4E6D7] border border-[#E5D2BC] py-4 px-6 text-center relative z-10">
          <h2 className="font-serif text-lg md:text-xl font-bold tracking-wide text-[#2A211C] uppercase">
            Shop by Size
          </h2>
          <p className="font-sans text-xs text-[#2A211C]/65 mt-1">
            Find your perfect fit
          </p>
        </div>

        <div className="mt-10 grid grid-cols-3 sm:grid-cols-6 gap-5 sm:gap-6">
          {SIZES.map((size) => (
            <button
              key={size}
              type="button"
              onClick={() => navigate(`/shop/all?size=${encodeURIComponent(size)}`)}
              id={`size-tile-${size.toLowerCase()}`}
              className="group flex flex-col items-center cursor-pointer"
            >
              {/* Hook decoration */}
              <span className="h-5 w-0.5 bg-[#B08D57]/60" />
              <span className="h-2.5 w-2.5 rounded-full border-2 border-[#B08D57] bg-white -mt-0.5" />

              <div className="mt-1.5 w-full rounded-xl border border-[#E5D2BC] bg-white shadow-sm group-hover:shadow-md group-hover:-translate-y-0.5 transition-all duration-300 py-6 px-2 flex flex-col items-center">
                <span className="font-serif text-xl sm:text-2xl font-bold text-[#2A211C]">
                  {size}
                </span>
                <span className="mt-2 h-0.5 w-6 bg-[#B08D57] rounded-full" />
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
