// Fixed definition of the Home Page's "Shop by Category" tiles. The set of
// categories (name/subtitle/link/productTypeId) is tied to the real catalog
// taxonomy, so it isn't admin-editable — only each tile's photo is, via the
// Homepage Media CMS (src/components/admin/HomepageMediaAdmin.tsx). This
// file is the shared source of truth for both the admin UI (which needs the
// list of fixed category slots to show upload cards for) and HomePage.tsx
// (which needs the same list plus its placeholder photo, used until an
// admin uploads a real one for that category).

export interface CategoryTileDefault {
  id: string; // matches productTypeId — also the CMS override key
  name: string;
  subtitle: string;
  link: string;
  productTypeId: string;
  defaultImage: string;
}

export const CATEGORY_TILE_DEFAULTS: CategoryTileDefault[] = [
  {
    id: 'dresses',
    name: 'Dresses',
    subtitle: 'Day to Evening',
    link: '/shop/product/dresses',
    productTypeId: 'dresses',
    defaultImage: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=600&q=80',
  },
  {
    id: 'tops-shirts',
    name: 'Top & Shirts',
    subtitle: 'Everyday Essentials',
    link: '/shop/product/tops-shirts',
    productTypeId: 'tops-shirts',
    defaultImage: 'https://images.unsplash.com/photo-1551803091-e20673f15770?w=600&q=80',
  },
  {
    id: 'shorts-skirts',
    name: 'Shorts & Skirts',
    subtitle: 'Warm-Weather Silhouettes',
    link: '/shop/product/shorts-skirts',
    productTypeId: 'shorts-skirts',
    defaultImage: 'https://images.unsplash.com/photo-1583496661160-fb5886a13d77?w=600&q=80',
  },
  {
    id: 'co-ord-sets',
    name: 'Co-Ord Sets',
    subtitle: 'Matching Duos',
    link: '/shop/product/co-ord-sets',
    productTypeId: 'co-ord-sets',
    defaultImage: 'https://images.unsplash.com/photo-1614251056216-f748f76cd228?w=600&q=80',
  },
  {
    id: 'trousers',
    name: 'Trousers',
    subtitle: 'Tailored & Relaxed',
    link: '/shop/product/trousers',
    productTypeId: 'trousers',
    defaultImage: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=600&q=80',
  },
  {
    id: 'jackets',
    name: 'Jackets',
    subtitle: 'Layers for Every Season',
    link: '/shop/product/jackets',
    productTypeId: 'jackets',
    defaultImage: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600&q=80',
  },
  {
    id: 'bags-pouches',
    name: 'Bags & Pouches',
    subtitle: 'Finishing Touches',
    link: '/shop/product/bags-pouches',
    productTypeId: 'bags-pouches',
    defaultImage: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?w=600&q=80',
  },
];
