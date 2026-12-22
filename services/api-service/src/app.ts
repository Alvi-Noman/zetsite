import express, { type Express } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import morgan from 'morgan';
import dashboardRoutes from './routes/dashboardRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import discountRoutes from './routes/discountRoutes.js';
import productRoutes from './routes/productRoutes.js';
import collectionRoutes from './routes/collectionRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import { UPLOAD_DIR } from './utils/media.js';
import mediaRoutes from './routes/mediaRoutes.js';
import pageRoutes from './routes/pageRoutes.js';
import landingPageRoutes from './routes/landingPageRoutes.js';
import themeRoutes from './routes/themeRoutes.js';
import storefrontRoutes from './routes/storefrontRoutes.js';
import globalSectionRoutes from './routes/globalSectionRoutes.js';
import formRoutes from './routes/formRoutes.js';
import orderRoutes from './routes/orderRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import metaRoutes from './routes/metaRoutes.js';
import catalogFeedRoutes from './routes/catalogFeedRoutes.js';
import checkoutSettingsRoutes from './routes/checkoutSettingsRoutes.js';
import shippingSettingsRoutes from './routes/shippingSettingsRoutes.js';
import abandonedCheckoutRoutes from './routes/abandonedCheckoutRoutes.js';
import recordingRoutes from './routes/recordingRoutes.js';
import pixelSettingsRoutes from './routes/pixelSettingsRoutes.js';
import integrationRoutes from './routes/integrationRoutes.js';
import fraudRoutes from './routes/fraudRoutes.js';

const app: Express = express();

// Every request arrives through our own proxies (Caddy, nginx, the storefront
// renderer) on the private Docker network. Without this, req.ip is the
// proxy's address, so all shoppers of all stores would share one rate limit.
// Only private addresses are trusted, so a visitor can't forge their IP.
app.set('trust proxy', 'loopback, linklocal, uniquelocal');

app.use(compression());
app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true, credentials: true }));
app.use(cookieParser());
// Long descriptions and pages with many sections outgrow the 100 KB default.
app.use(express.json({ limit: '1mb' }));
app.use(morgan('dev'));

app.get('/api/v1/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api-service' });
});

app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/analytics', analyticsRoutes);
app.use('/api/v1/discounts', discountRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/collections', collectionRoutes);
app.use('/api/v1/uploads', uploadRoutes);
app.use('/api/v1/media', mediaRoutes);
app.use('/api/v1/pages', pageRoutes);
app.use('/api/v1/landing-pages', landingPageRoutes);
app.use('/api/v1/themes', themeRoutes);
app.use('/api/v1/storefront', storefrontRoutes);
app.use('/api/v1/global-sections', globalSectionRoutes);
app.use('/api/v1/form-submissions', formRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/meta', metaRoutes);
app.use('/api/v1/catalog-feed', catalogFeedRoutes);
app.use('/api/v1/checkout-settings', checkoutSettingsRoutes);
app.use('/api/v1/shipping-settings', shippingSettingsRoutes);
app.use('/api/v1/abandoned-checkouts', abandonedCheckoutRoutes);
app.use('/api/v1/recordings', recordingRoutes);
app.use('/api/v1/pixel-settings', pixelSettingsRoutes);
app.use('/api/v1/integrations', integrationRoutes);
app.use('/api/v1/fraud', fraudRoutes);
app.use(
  '/api/uploads',
  express.static(UPLOAD_DIR, {
    maxAge: '1y',
    immutable: true,
    // The bundled mime-db doesn't know .avif; without this it's served as
    // application/octet-stream, which some browsers won't decode as an image.
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.avif')) {
        res.setHeader('Content-Type', 'image/avif');
      }
    },
  }),
);

export default app;
