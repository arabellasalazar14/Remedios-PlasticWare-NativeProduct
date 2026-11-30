import { useState, useEffect, useRef, useCallback } from "react";
import "./index.css";
import "./shop.css";
import { useAuth } from "./context/AuthContext";

import Login       from "./pages/auth/Login";
import Register    from "./pages/auth/Register";
import AdminLayout from "./layouts/AdminLayout";
import ProductsTab from "./pages/admin/Inventory";
import POSOrders   from "./pages/admin/POSOrders";
import Promotions  from "./pages/admin/Promotions";
import Analytics   from "./pages/admin/Analytics";

import Header         from "./components/Header";
import Shop           from "./pages/customer/Shop";
import MyOrders       from "./pages/customer/MyOrders";
import CheckoutModal  from "./components/CheckoutModal";

import {
  fetchProducts,
  fetchPromotions,
  quoteCart,
  checkout,
  fetchMyOrders,
  fetchMyOrder,
  cancelOrder,
} from "./utils/api";

export default function App() {
  const { auth, logout } = useAuth();
  const [authView,  setAuthView]  = useState("login");
  const [adminPage, setAdminPage] = useState("inventory");

  // ── Shop state ────────────────────────────────────────────────
  const [products,    setProducts]    = useState([]);
  const [promotions,  setPromotions]  = useState([]);
  const [loaded,      setLoaded]      = useState(false);
  const [search,      setSearch]      = useState("");
  const [category,    setCategory]    = useState("");
  const [cart,        setCart]        = useState([]);
  const [cartLines,   setCartLines]   = useState([]);
  const [totals,      setTotals]      = useState({ subtotal: 0, discount: 0, total: 0, itemCount: 0 });
  const [voucher,     setVoucher]     = useState(null);
  const cartRef = useRef(null);

  // ── View: 'shop' | 'orders' | 'checkout' ─────────────────────
  const [view, setView] = useState("shop");

  // ── Checkout modal ────────────────────────────────────────────
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  // ── Orders state ──────────────────────────────────────────────
  const [orders,          setOrders]          = useState([]);
  const [ordersLoading,   setOrdersLoading]   = useState(false);
  const [itemsCache,      setItemsCache]      = useState({});   // order_id -> items[]
  const [lastPlacedOrder, setLastPlacedOrder] = useState(null);

  // ── Load products & promotions ────────────────────────────────
  useEffect(() => {
    if (!auth || auth.user?.role === "admin") return;
    fetchProducts().then(setProducts).finally(() => setLoaded(true));
    fetchPromotions().then(setPromotions);
  }, [auth]);

  // ── Re-price cart whenever it changes ────────────────────────
  useEffect(() => {
    if (cart.length === 0) {
      setCartLines([]);
      setTotals({ subtotal: 0, discount: 0, total: 0, itemCount: 0 });
      return;
    }
    quoteCart(cart, voucher?.code)
      .then((quote) => {
        const lines = quote.lines
          .map((l) => ({
            product:  products.find((p) => p.id === l.productId),
            quantity: l.quantity,
            pricing:  l,
          }))
          .filter((l) => l.product);
        setCartLines(lines);
        setTotals({
          subtotal:  quote.subtotal,
          discount:  quote.discount ?? 0,
          total:     quote.total,
          itemCount: cart.reduce((s, i) => s + i.quantity, 0),
        });
        if (quote.voucher) setVoucher((v) => ({ ...v, ...quote.voucher }));
      })
      .catch(() => {
        const lines = cart
          .map((item) => ({
            product:  products.find((p) => p.id === item.productId),
            quantity: item.quantity,
            pricing:  null,
          }))
          .filter((l) => l.product);
        setCartLines(lines);
        const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
        setTotals({
          subtotal,
          discount:  0,
          total:     subtotal,
          itemCount: cart.reduce((s, i) => s + i.quantity, 0),
        });
      });
  }, [cart, voucher?.code, products]);

  // ── Load orders when navigating to My Orders ─────────────────
  useEffect(() => {
    if (view !== "orders" || !auth?.token) return;
    setOrdersLoading(true);
    fetchMyOrders(auth.token)
      .then(setOrders)
      .catch(() => {})
      .finally(() => setOrdersLoading(false));
  }, [view, auth]);

  // ── Also load orders on first login so My Orders is ready ────
  useEffect(() => {
    if (!auth || auth.user?.role === "admin" || !auth.token) return;
    fetchMyOrders(auth.token)
      .then(setOrders)
      .catch(() => {});
  }, [auth]);

  // ── Refresh orders whenever we return to the orders view ─────
  const refreshOrders = useCallback(() => {
    if (!auth?.token) return;
    setOrdersLoading(true);
    fetchMyOrders(auth.token)
      .then(setOrders)
      .catch(() => {})
      .finally(() => setOrdersLoading(false));
  }, [auth]);

  // ── Listen for 'go-shop' event (from MyOrders "Continue Shopping") ──
  useEffect(() => {
    const handler = () => setView("shop");
    window.addEventListener("go-shop", handler);
    return () => window.removeEventListener("go-shop", handler);
  }, []);

  // ── Load items for a single order (lazy) ─────────────────────
  const handleToggleOrderItems = useCallback((orderId) => {
    if (itemsCache[orderId]) return;
    fetchMyOrder(auth?.token, orderId)
      .then((full) => {
        setItemsCache((prev) => ({ ...prev, [orderId]: full.items }));
      })
      .catch(() => {
        setItemsCache((prev) => ({ ...prev, [orderId]: [] }));
      });
  }, [itemsCache, auth]);

  // ── Cart & checkout actions ───────────────────────────────────
  const actions = {
    addToCart: (product) => {
      setCart((prev) => {
        const existing = prev.find((i) => i.productId === product.id);
        if (existing) {
          if (existing.quantity >= product.stock) return prev;
          return prev.map((i) =>
            i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i
          );
        }
        return [...prev, { productId: product.id, quantity: 1 }];
      });
    },
    changeQty: (productId, delta) => {
      setCart((prev) =>
        prev
          .map((i) => (i.productId === productId ? { ...i, quantity: i.quantity + delta } : i))
          .filter((i) => i.quantity > 0)
      );
    },
    removeFromCart: (productId) =>
      setCart((prev) => prev.filter((i) => i.productId !== productId)),
    clearCart: () => { setCart([]); setVoucher(null); },
    applyVoucher: async (code) => {
      setVoucher({ code, checking: true });
      try {
        const quote = await quoteCart(cart, code);
        setVoucher({ code, ...quote.voucher, ok: quote.voucher?.ok ?? false });
      } catch {
        setVoucher({ code, ok: false, reason: "notfound" });
      }
    },
    removeVoucher: () => setVoucher(null),
    openCheckout:  () => setCheckoutOpen(true),
  };

  // ── Place order (called from CheckoutModal) ───────────────────
  const handlePlaceOrder = async (customerName, paymentMethod, paymentRefNo) => {
    const order = await checkout({
      token: auth?.token,
      customerName,
      paymentMethod,
      paymentRefNo,
      voucherCode: voucher?.applied ? voucher.code : undefined,
      items: cart,
    });
    // Clear the cart and close the modal
    setCart([]);
    setVoucher(null);
    setCheckoutOpen(false);
    // Store the placed order and go to My Orders
    setLastPlacedOrder(order);
    setItemsCache((prev) => ({ ...prev, [order.order_id]: order.items }));
    setOrders((prev) => [order, ...prev]);
    setView("orders");
  };

  // ── Cancel order (called from MyOrders) ───────────────────────
  const handleCancelOrder = useCallback(async (orderId) => {
    const updated = await cancelOrder(auth?.token, orderId);
    setOrders((prev) =>
      prev.map((o) => o.order_id === orderId ? { ...o, ...updated.message, items: undefined } : o)
    );
    setItemsCache((prev) => ({ ...prev, [orderId]: updated.message.items }));
  }, [auth]);

  // ── Auth screens ──────────────────────────────────────────────
  if (!auth) {
    return (
      <div className="auth-layout">
        <div className="auth-hero">
          <div className="auth-hero-brand">
            <div className="auth-hero-logo">R</div>
            <strong>Remedios</strong>
            <small>Plastic Ware &amp; Native Products</small>
          </div>
          <div className="auth-hero-body">
            <p className="auth-hero-label">REMEDIOS NATIVE &amp; PLASTIC PRODUCTS</p>
            <h1 className="auth-hero-heading">Your everyday essentials,<br />one tap away.</h1>
            <p className="auth-hero-desc">
              Shop native crafts, plastic ware and more. Sign in to browse
              products, place orders, and track deliveries.
            </p>
            <div className="auth-hero-cards">
              <div className="auth-hero-card">
                <span className="auth-hero-card-icon">🧺</span>
                <div><strong>Native Products</strong><small>Baskets, mats, and local crafts</small></div>
              </div>
              <div className="auth-hero-card">
                <span className="auth-hero-card-icon">🛒</span>
                <div><strong>Easy Ordering</strong><small>Browse and order online</small></div>
              </div>
              <div className="auth-hero-card">
                <span className="auth-hero-card-icon">📦</span>
                <div><strong>Order Tracking</strong><small>Track your orders in real time</small></div>
              </div>
              <div className="auth-hero-card">
                <span className="auth-hero-card-icon">🏷️</span>
                <div><strong>Promotions</strong><small>Exclusive vouchers and deals</small></div>
              </div>
            </div>
          </div>
        </div>
        <div className="auth-panel">
          {authView === "login"
            ? <Login    onGoRegister={() => setAuthView("register")} />
            : <Register onGoLogin={()   => setAuthView("login")} />
          }
        </div>
      </div>
    );
  }

  // ── Admin screens ─────────────────────────────────────────────
  if (auth.user?.role === "admin") {
    const pageMap = {
      inventory:    <ProductsTab />,
      "pos-orders": <POSOrders />,
      promotions:   <Promotions />,
      analytics:    <Analytics />,
    };
    return (
      <AdminLayout page={adminPage} onNav={setAdminPage}>
        {pageMap[adminPage] ?? <p>Page not found.</p>}
      </AdminLayout>
    );
  }

  // ── Customer screens ──────────────────────────────────────────
  return (
    <div className="customer-layout">
      <Header
        view={view}
        onChangeView={(v) => { setView(v); setCheckoutOpen(false); }}
        cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
        onOpenCart={() => cartRef.current?.scrollIntoView({ behavior: "smooth" })}
      />

      <div className="customer-content">
        {view === "orders" ? (
          <MyOrders
            orders={orders}
            loading={ordersLoading}
            lastPlacedOrder={lastPlacedOrder}
            onDismissBanner={() => setLastPlacedOrder(null)}
            itemsCache={itemsCache}
            onToggle={handleToggleOrderItems}
            onRefresh={refreshOrders}
            onCancel={handleCancelOrder}
          />
        ) : (
          <Shop
            products={products}
            loaded={loaded}
            promotions={promotions}
            search={search}
            onSearch={setSearch}
            category={category}
            onCategory={setCategory}
            cart={cart}
            cartLines={cartLines}
            totals={totals}
            voucher={voucher}
            actions={actions}
            cartRef={cartRef}
          />
        )}
      </div>

      {checkoutOpen && (
        <CheckoutModal
          lines={cartLines}
          totals={totals}
          voucher={voucher}
          onClose={() => setCheckoutOpen(false)}
          onPlaceOrder={handlePlaceOrder}
        />
      )}
    </div>
  );
}
