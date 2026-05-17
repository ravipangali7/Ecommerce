// Dummy data for the entire application
import colors from '@/constants/colors';

export const categories = [
  { id: 1, name: 'Smartphones', slug: 'smartphones', image: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=400', status: true, featured: true, productsCount: 45 },
  { id: 2, name: 'Laptops', slug: 'laptops', image: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=400', status: true, featured: true, productsCount: 32 },
  { id: 3, name: 'Tablets', slug: 'tablets', image: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400', status: true, featured: false, productsCount: 18 },
  { id: 4, name: 'Accessories', slug: 'accessories', image: 'https://images.unsplash.com/photo-1583394838336-acd977736f90?w=400', status: true, featured: true, productsCount: 67 },
  { id: 5, name: 'Audio', slug: 'audio', image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400', status: true, featured: false, productsCount: 24 },
  { id: 6, name: 'Wearables', slug: 'wearables', image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400', status: true, featured: true, productsCount: 19 },
];

export const subcategories = [
  { id: 1, categoryId: 1, name: 'Android Phones', slug: 'android-phones' },
  { id: 2, categoryId: 1, name: 'iPhones', slug: 'iphones' },
  { id: 3, categoryId: 2, name: 'Gaming Laptops', slug: 'gaming-laptops' },
  { id: 4, categoryId: 2, name: 'Ultrabooks', slug: 'ultrabooks' },
];

export const brands = [
  { id: 1, name: 'Apple', slug: 'apple', image: 'https://logo.clearbit.com/apple.com' },
  { id: 2, name: 'Samsung', slug: 'samsung', image: 'https://logo.clearbit.com/samsung.com' },
  { id: 3, name: 'OnePlus', slug: 'oneplus', image: 'https://logo.clearbit.com/oneplus.com' },
  { id: 4, name: 'Xiaomi', slug: 'xiaomi', image: 'https://logo.clearbit.com/xiaomi.com' },
  { id: 5, name: 'Sony', slug: 'sony', image: 'https://logo.clearbit.com/sony.com' },
  { id: 6, name: 'Dell', slug: 'dell', image: 'https://logo.clearbit.com/dell.com' },
];

export const products = [
  { id: 1, name: 'iPhone 15 Pro Max', slug: 'iphone-15-pro-max', sku: 'IPH15PM-256', categoryId: 1, brandId: 1, price: 189999, discount: 10, discountType: 'percentage' as const, stock: 25, isActive: true, isFeatured: true, rating: 4.8, reviewCount: 245, image: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=400', images: ['https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=800'], shortDescription: 'The most powerful iPhone ever with A17 Pro chip', emiEligible: true, isLaunch: true, hasVariations: true, views: 1250 },
  { id: 2, name: 'Samsung Galaxy S24 Ultra', slug: 'samsung-galaxy-s24-ultra', sku: 'SGS24U-256', categoryId: 1, brandId: 2, price: 134999, discount: 5000, discountType: 'flat' as const, stock: 42, isActive: true, isFeatured: true, rating: 4.6, reviewCount: 189, image: 'https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?w=400', images: [], shortDescription: 'Galaxy AI powered flagship', emiEligible: true, isLaunch: true, hasVariations: true, views: 980 },
  { id: 3, name: 'MacBook Pro 14" M3', slug: 'macbook-pro-14-m3', sku: 'MBP14M3-512', categoryId: 2, brandId: 1, price: 249999, discount: 15, discountType: 'percentage' as const, stock: 12, isActive: true, isFeatured: true, rating: 4.9, reviewCount: 167, image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=400', images: [], shortDescription: 'Supercharged by M3 Pro or M3 Max', emiEligible: true, isLaunch: true, hasVariations: true, views: 2100 },
  { id: 4, name: 'OnePlus 12', slug: 'oneplus-12', sku: 'OP12-256', categoryId: 1, brandId: 3, price: 69999, discount: 8, discountType: 'percentage' as const, stock: 55, isActive: true, isFeatured: false, rating: 4.5, reviewCount: 98, image: 'https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=400', images: [], shortDescription: 'Flagship killer with Snapdragon 8 Gen 3', emiEligible: true, isLaunch: true, hasVariations: true, views: 750 },
  { id: 5, name: 'Sony WH-1000XM5', slug: 'sony-wh-1000xm5', sku: 'SNYWH5-BLK', categoryId: 5, brandId: 5, price: 29999, discount: 3000, discountType: 'flat' as const, stock: 80, isActive: true, isFeatured: true, rating: 4.7, reviewCount: 312, image: 'https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?w=400', images: [], shortDescription: 'Industry-leading noise cancellation', emiEligible: false, isLaunch: true, hasVariations: false, views: 1560 },
  { id: 6, name: 'iPad Air M2', slug: 'ipad-air-m2', sku: 'IPDAM2-128', categoryId: 3, brandId: 1, price: 79999, discount: 5, discountType: 'percentage' as const, stock: 30, isActive: true, isFeatured: true, rating: 4.6, reviewCount: 78, image: 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=400', images: [], shortDescription: 'Powerful. Colorful. Wonderful.', emiEligible: true, isLaunch: true, hasVariations: true, views: 620 },
  { id: 7, name: 'Apple Watch Ultra 2', slug: 'apple-watch-ultra-2', sku: 'AWU2-49', categoryId: 6, brandId: 1, price: 89999, discount: 0, discountType: 'flat' as const, stock: 15, isActive: true, isFeatured: false, rating: 4.8, reviewCount: 56, image: 'https://images.unsplash.com/photo-1434493789847-2f02dc6ca35d?w=400', images: [], shortDescription: 'The most rugged and capable Apple Watch', emiEligible: true, isLaunch: true, hasVariations: false, views: 890 },
  { id: 8, name: 'Dell XPS 15', slug: 'dell-xps-15', sku: 'DXPS15-512', categoryId: 2, brandId: 6, price: 179999, discount: 12, discountType: 'percentage' as const, stock: 8, isActive: true, isFeatured: true, rating: 4.4, reviewCount: 134, image: 'https://images.unsplash.com/photo-1593642702749-b7d2a804c22e?w=400', images: [], shortDescription: 'Infinitely powerful. Beautifully crafted.', emiEligible: true, isLaunch: true, hasVariations: true, views: 445 },
];

export { formatPrice, getFinalPrice } from '@/lib/formatPrice';

export const flashDeal = {
  id: 1,
  title: 'Flash Sale - Limited Time!',
  startTime: new Date(Date.now() - 3600000),
  endTime: new Date(Date.now() + 86400000 * 2),
  bannerImage: '',
  products: [products[0], products[1], products[4], products[3]],
};

export const banners = [
  { id: 1, title: 'New Arrivals - iPhone 15 Pro', image: 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=1200', linkUrl: '/product/iphone-15-pro-max', subtitle: 'Experience the future of smartphones', cta: 'Shop Now' },
  { id: 2, title: 'MacBook Pro M3 Series', image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1200', linkUrl: '/product/macbook-pro-14-m3', subtitle: 'Supercharged for pros', cta: 'Explore' },
  { id: 3, title: 'Audio Sale - Up to 30% Off', image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=1200', linkUrl: '/category/audio', subtitle: 'Premium sound, premium deals', cta: 'Shop Deals' },
];

export const orders = [
  { id: 1, orderNumber: 'ORD-2024-0001', customerId: 1, customerName: 'Ram Sharma', customerEmail: 'ram@example.com', subtotal: 189999, shippingFee: 0, discount: 18999, total: 171000, paymentMethod: 'esewa', paymentStatus: 'completed', orderStatus: 'delivered', placedAt: '2024-01-15', items: [{ productId: 1, name: 'iPhone 15 Pro Max', quantity: 1, price: 189999, image: products[0].image }], shippingName: 'Ram Sharma', shippingPhone: '9841234567', shippingCity: 'Kathmandu', shippingAddress: 'Thamel, Kathmandu' },
  { id: 2, orderNumber: 'ORD-2024-0002', customerId: 2, customerName: 'Sita Devi', customerEmail: 'sita@example.com', subtotal: 134999, shippingFee: 200, discount: 5000, total: 130199, paymentMethod: 'khalti', paymentStatus: 'completed', orderStatus: 'shipped', placedAt: '2024-01-18', items: [{ productId: 2, name: 'Samsung Galaxy S24 Ultra', quantity: 1, price: 134999, image: products[1].image }], shippingName: 'Sita Devi', shippingPhone: '9851234567', shippingCity: 'Pokhara', shippingAddress: 'Lakeside, Pokhara' },
  { id: 3, orderNumber: 'ORD-2024-0003', customerId: 3, customerName: 'Hari Bahadur', customerEmail: 'hari@example.com', subtotal: 249999, shippingFee: 0, discount: 37499, total: 212500, paymentMethod: 'bank_transfer', paymentStatus: 'pending', orderStatus: 'processing', placedAt: '2024-01-20', items: [{ productId: 3, name: 'MacBook Pro 14"', quantity: 1, price: 249999, image: products[2].image }], shippingName: 'Hari Bahadur', shippingPhone: '9861234567', shippingCity: 'Lalitpur', shippingAddress: 'Pulchowk, Lalitpur' },
  { id: 4, orderNumber: 'ORD-2024-0004', customerId: 1, customerName: 'Ram Sharma', customerEmail: 'ram@example.com', subtotal: 69999, shippingFee: 150, discount: 5599, total: 64550, paymentMethod: 'cod', paymentStatus: 'pending', orderStatus: 'processing', placedAt: '2024-01-22', items: [{ productId: 4, name: 'OnePlus 12', quantity: 1, price: 69999, image: products[3].image }], shippingName: 'Ram Sharma', shippingPhone: '9841234567', shippingCity: 'Kathmandu', shippingAddress: 'Thamel, Kathmandu' },
  { id: 5, orderNumber: 'ORD-2024-0005', customerId: 4, customerName: 'Gita Thapa', customerEmail: 'gita@example.com', subtotal: 29999, shippingFee: 100, discount: 3000, total: 27099, paymentMethod: 'esewa', paymentStatus: 'completed', orderStatus: 'delivered', placedAt: '2024-01-25', items: [{ productId: 5, name: 'Sony WH-1000XM5', quantity: 1, price: 29999, image: products[4].image }], shippingName: 'Gita Thapa', shippingPhone: '9871234567', shippingCity: 'Bhaktapur', shippingAddress: 'Durbar Square, Bhaktapur' },
];

export const customers = [
  { id: 1, name: 'Ram Sharma', email: 'ram@example.com', phone: '9841234567', profilePhoto: '', isActive: true, role: 'customer', totalOrders: 5, totalSpent: 425000, points: 1200, referralCode: 'RAM2024', lastLoginAt: '2024-01-25', createdAt: '2023-06-15' },
  { id: 2, name: 'Sita Devi', email: 'sita@example.com', phone: '9851234567', profilePhoto: '', isActive: true, role: 'customer', totalOrders: 3, totalSpent: 280000, points: 800, referralCode: 'SITA2024', lastLoginAt: '2024-01-24', createdAt: '2023-08-20' },
  { id: 3, name: 'Hari Bahadur', email: 'hari@example.com', phone: '9861234567', profilePhoto: '', isActive: true, role: 'customer', totalOrders: 7, totalSpent: 650000, points: 2500, referralCode: 'HARI2024', lastLoginAt: '2024-01-26', createdAt: '2023-03-10' },
  { id: 4, name: 'Gita Thapa', email: 'gita@example.com', phone: '9871234567', profilePhoto: '', isActive: false, role: 'customer', totalOrders: 2, totalSpent: 95000, points: 300, referralCode: 'GITA2024', lastLoginAt: '2024-01-10', createdAt: '2023-11-05' },
];

export const reviews = [
  { id: 1, customerId: 1, customerName: 'Ram Sharma', productId: 1, productName: 'iPhone 15 Pro Max', rating: 5, review: 'Absolutely amazing phone! The camera quality is outstanding and the titanium build feels premium.', isApproved: true, isReported: false, createdAt: '2024-01-20' },
  { id: 2, customerId: 2, customerName: 'Sita Devi', productId: 2, productName: 'Samsung Galaxy S24 Ultra', rating: 4, review: 'Great phone with excellent AI features. Battery life could be better though.', isApproved: true, isReported: false, createdAt: '2024-01-22' },
  { id: 3, customerId: 3, customerName: 'Hari Bahadur', productId: 3, productName: 'MacBook Pro 14"', rating: 5, review: 'Best laptop I\'ve ever owned. M3 chip is incredibly fast for video editing.', isApproved: true, isReported: false, createdAt: '2024-01-24' },
  { id: 4, customerId: 4, customerName: 'Gita Thapa', productId: 5, productName: 'Sony WH-1000XM5', rating: 5, review: 'Noise cancellation is magical! Perfect for flights and commutes.', isApproved: false, isReported: false, createdAt: '2024-01-26' },
];

export const coupons = [
  { id: 1, code: 'WELCOME10', description: '10% off on first order', discountType: 'percentage', discountValue: 10, startDate: '2024-01-01', endDate: '2024-12-31', usageLimit: 1000, usedCount: 234, isActive: true },
  { id: 2, code: 'FLAT5000', description: 'Rs 5000 off on orders above Rs 50000', discountType: 'flat', discountValue: 5000, startDate: '2024-01-01', endDate: '2024-06-30', usageLimit: 500, usedCount: 89, isActive: true },
  { id: 3, code: 'NEWYEAR25', description: '25% off on all products', discountType: 'percentage', discountValue: 25, startDate: '2024-01-01', endDate: '2024-01-31', usageLimit: 200, usedCount: 200, isActive: false },
];

export const emiApplications = [
  { id: 1, customerId: 1, customerName: 'Ram Sharma', productId: 1, productName: 'iPhone 15 Pro Max', productPrice: 189999, downpayment: 50000, emiAmount: 12444, tenureMonths: 12, interestRate: 12, totalAmount: 149328, status: 'approved', createdAt: '2024-01-10' },
  { id: 2, customerId: 3, customerName: 'Hari Bahadur', productId: 3, productName: 'MacBook Pro 14"', productPrice: 249999, downpayment: 80000, emiAmount: 15833, tenureMonths: 12, interestRate: 12, totalAmount: 189996, status: 'pending', createdAt: '2024-01-18' },
];

export const transactions = [
  { id: 1, userId: null, type: 'deposit', amount: 171000, balanceBefore: 500000, balanceAfter: 671000, description: 'Order ORD-2024-0001 payment', createdAt: '2024-01-15' },
  { id: 2, userId: null, type: 'deposit', amount: 130199, balanceBefore: 671000, balanceAfter: 801199, description: 'Order ORD-2024-0002 payment', createdAt: '2024-01-18' },
  { id: 3, userId: null, type: 'withdrawal', amount: 50000, balanceBefore: 801199, balanceAfter: 751199, description: 'Supplier payment - Apple', createdAt: '2024-01-20' },
];

export const blogPosts = [
  { id: 1, title: 'Top 10 Smartphones of 2024', slug: 'top-10-smartphones-2024', excerpt: 'Discover the best smartphones that are redefining mobile technology this year.', content: '', featuredImage: 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=600', categoryId: 1, categoryName: 'Tech Reviews', authorName: 'Admin', status: 'published', views: 1250, publishedAt: '2024-01-15', readingTime: 8 },
  { id: 2, title: 'MacBook Pro vs Dell XPS: Which to Choose?', slug: 'macbook-vs-dell-xps', excerpt: 'A detailed comparison between two of the best laptops in the market.', content: '', featuredImage: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600', categoryId: 1, categoryName: 'Comparisons', authorName: 'Admin', status: 'published', views: 890, publishedAt: '2024-01-20', readingTime: 12 },
  { id: 3, title: 'How to Choose the Perfect Headphones', slug: 'choose-perfect-headphones', excerpt: 'A comprehensive guide to picking the right headphones for your needs.', content: '', featuredImage: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600', categoryId: 2, categoryName: 'Guides', authorName: 'Admin', status: 'published', views: 654, publishedAt: '2024-01-25', readingTime: 6 },
];

export const contactMessages = [
  { id: 1, name: 'Bikash KC', email: 'bikash@example.com', phone: '9801234567', subject: 'Product Inquiry', message: 'Hi, I wanted to know if the iPhone 15 Pro Max comes with warranty?', isRead: false, createdAt: '2024-01-26' },
  { id: 2, name: 'Priya Maharjan', email: 'priya@example.com', phone: '9811234567', subject: 'Delivery Issue', message: 'My order ORD-2024-0003 has been processing for too long. When will it ship?', isRead: true, createdAt: '2024-01-24' },
];

export const shippingPlaces = [
  { id: 1, place: 'Inside Kathmandu Valley', price: 100, status: true },
  { id: 2, place: 'Outside Kathmandu Valley', price: 250, status: true },
  { id: 3, place: 'Remote Areas', price: 500, status: true },
];

export const pointsTransactions = [
  { id: 1, userId: 1, points: 500, type: 'earned', description: 'Order ORD-2024-0001 points', balanceBefore: 700, balanceAfter: 1200, createdAt: '2024-01-15' },
  { id: 2, userId: 1, points: -200, type: 'used', description: 'Redeemed on order ORD-2024-0004', balanceBefore: 1200, balanceAfter: 1000, createdAt: '2024-01-22' },
  { id: 3, userId: 1, points: 200, type: 'earned', description: 'Referral bonus - Sita Devi', balanceBefore: 1000, balanceAfter: 1200, createdAt: '2024-01-24' },
];

export const referrals = [
  { id: 1, referrerId: 1, referredUserName: 'Sita D.', pointsAwarded: 200, status: 'awarded', createdAt: '2024-01-20' },
  { id: 2, referrerId: 1, referredUserName: 'Bikash K.', pointsAwarded: 0, status: 'pending', createdAt: '2024-01-25' },
];

export const wishlistItems = [products[2], products[4], products[6]];

export const cartItems = [
  { id: 1, product: products[0], quantity: 1, variation: 'Blue / 256GB' },
  { id: 2, product: products[4], quantity: 2, variation: 'Black' },
];

export const subscribers = [
  { id: 1, email: 'subscriber1@example.com', status: 'active', createdAt: '2024-01-10' },
  { id: 2, email: 'subscriber2@example.com', status: 'active', createdAt: '2024-01-15' },
  { id: 3, email: 'subscriber3@example.com', status: 'unsubscribed', createdAt: '2024-01-05' },
];

export const locations = [
  { id: 1, name: 'Ecommerce Mobile - Thamel', location: 'Thamel, Kathmandu', contact: '01-4234567', time: '10:00 AM - 8:00 PM', inValley: true },
  { id: 2, name: 'Ecommerce Mobile - Pokhara', location: 'Lakeside, Pokhara', contact: '061-523456', time: '10:00 AM - 7:00 PM', inValley: false },
];

export const preBookings = [
  { id: 1, customerId: 1, productId: 1, productName: 'iPhone 15 Pro Max', quantity: 1, status: 'confirmed', advancePaid: 50000, balanceDue: 121000, createdAt: '2024-01-10' },
];

export const refundRequests = [
  { id: 1, customerId: 2, customerName: 'Sita Devi', orderId: 2, orderNumber: 'ORD-2024-0002', refundAmount: 130199, status: 'pending', reason: 'Product not as described', createdAt: '2024-01-22' },
];

export const adminStats = {
  totalRevenue: 2400000,
  ordersToday: 47,
  newCustomers: 23,
  activeProducts: 342,
  lowStockProducts: 12,
  revenueTrend: 12,
  ordersTrend: 8,
  customersTrend: 5,
};

export const revenueChart = [
  { month: 'Jan', revenue: 180000 }, { month: 'Feb', revenue: 220000 }, { month: 'Mar', revenue: 195000 },
  { month: 'Apr', revenue: 240000 }, { month: 'May', revenue: 210000 }, { month: 'Jun', revenue: 280000 },
  { month: 'Jul', revenue: 260000 }, { month: 'Aug', revenue: 310000 }, { month: 'Sep', revenue: 290000 },
  { month: 'Oct', revenue: 350000 }, { month: 'Nov', revenue: 380000 }, { month: 'Dec', revenue: 420000 },
];

export const orderStatusChart = [
  { name: 'Processing', value: 35, color: '#2563EB' },
  { name: 'Shipped', value: 25, color: '#F5A623' },
  { name: 'Delivered', value: 55, color: '#16A34A' },
  { name: 'Cancelled', value: 8, color: '#DC2626' },
];
