import { create } from 'zustand';
import { mockOrders } from '../data/mockData';
import apiClient from '../services/client';
import useNotificationStore from './useNotificationStore';
import useAuthStore from './useAuthStore';
import useAdminStore from './useAdminStore';
import { getManualOrderStatusLabel, isManualStatusEditableOrder, normalizeManualOrderStatus } from '../utils/orders';

const dataProvider = (import.meta.env.VITE_DATA_PROVIDER || 'mock').toLowerCase();
const isRealProvider = dataProvider === 'real';
const fetchedOrderScopesThisSession = new Set();

const ORDERS_CACHE_TTL = 0; // disable caching; always fetch fresh by default
let ordersRequest = null;
let ordersRequestScope = '';

const preserveXenaVerificationSnapshot = (incomingOrder, existingOrder = null) => {
  if (!incomingOrder || !existingOrder) return incomingOrder;

  const incomingCustomerInput = incomingOrder?.customerInput || {};
  const existingCustomerInput = existingOrder?.customerInput || {};
  const verificationSnapshot = incomingOrder?.xenaVerificationSnapshot
    || incomingCustomerInput?.verificationSnapshot
    || existingOrder?.xenaVerificationSnapshot
    || existingCustomerInput?.verificationSnapshot
    || null;

  if (!verificationSnapshot) return incomingOrder;

  return {
    ...incomingOrder,
    xenaVerificationSnapshot: incomingOrder?.xenaVerificationSnapshot || verificationSnapshot,
    customerInput: {
      ...existingCustomerInput,
      ...incomingCustomerInput,
      verificationSnapshot,
    },
  };
};

const useOrderStore = create((set, get) => ({
      // =====================================================================================
      // FINANCIAL SNAPSHOT SYSTEM - CRITICAL BUSINESS LOGIC
      // =====================================================================================
      // Each order gets a FINANCIAL SNAPSHOT at creation time that includes:
      // - originalCurrency: User's currency at order time
      // - originalAmount: Price in coins at order time
      // - exchangeRateAtExecution: Exchange rate at order creation
      // - pricingSnapshot: Complete pricing context (base price, discounts, etc.)
      //
      // This ensures orders maintain their prices even if product prices or
      // exchange rates change after order creation.
      // =====================================================================================
      orders: isRealProvider ? [] : mockOrders,
      ordersLastLoadedAt: 0,
      ordersLastLoadedScope: '',

      // ── Admin paginated orders (separate from customer orders) ────────
      adminOrders: [],
      adminPagination: { page: 1, limit: 20, total: 0, pages: 0 },
      adminOrdersLoading: false,

      /**
       * Fetch admin orders with server-side pagination.
       * Does NOT use the regular orders cache — admin has its own state slice.
       */
      loadAdminOrders: async ({ page = 1, limit = 20, status, search, startDate, endDate } = {}) => {
        set({ adminOrdersLoading: true });
        try {
          const result = await apiClient.orders.listPaginated({ page, limit, status, search, startDate, endDate });
          set({
            adminOrders: result.orders,
            adminPagination: result.pagination,
            adminOrdersLoading: false,
          });
          return result;
        } catch (error) {
          set({ adminOrdersLoading: false });
          throw error;
        }
      },

      loadOrders: async (userId, { force = true } = {}) => {
        const scope = userId ? `user:${userId}` : 'all';

        const { orders } = get();
        const hasOrders = Array.isArray(orders) && orders.length > 0;
        if (!force && hasOrders) return orders;

        if (ordersRequest && ordersRequestScope === scope) {
          return ordersRequest;
        }

        ordersRequestScope = scope;
        ordersRequest = apiClient.orders.list(userId)
          .then((items) => {
            const fetchedOrders = Array.isArray(items) ? items : (isRealProvider ? [] : mockOrders);
            const existingById = new Map((get().orders || []).map((entry) => [String(entry?.id || ''), entry]));
            const nextOrders = fetchedOrders.map((entry) => (
              preserveXenaVerificationSnapshot(entry, existingById.get(String(entry?.id || '')))
            ));
            set({
              orders: nextOrders,
              ordersLastLoadedAt: Date.now(),
              ordersLastLoadedScope: scope,
            });

            if (isRealProvider) {
              fetchedOrderScopesThisSession.add(scope);
            }
            return nextOrders;
          })
          .catch((_error) => {
            if (!hasOrders || get().ordersLastLoadedScope !== scope) {
              const fallbackOrders = userId
                ? mockOrders.filter((entry) => entry.userId === userId)
                : mockOrders;

              set({
                orders: isRealProvider ? [] : fallbackOrders,
                ordersLastLoadedScope: scope,
              });
            }
            return get().orders;
          })
          .finally(() => {
            ordersRequest = null;
            ordersRequestScope = '';
          });

        return ordersRequest;
      },

      getOrderById: async (orderId, userId = null) => {
        const normalizedOrderId = String(orderId || '').trim();
        if (!normalizedOrderId) return null;

        const fetchedOrder = await apiClient.orders.getById(normalizedOrderId, userId);
        if (!fetchedOrder) return null;

        const existingOrder = (get().orders || []).find((entry) => entry.id === fetchedOrder.id) || null;
        const resolvedOrder = preserveXenaVerificationSnapshot(fetchedOrder, existingOrder);

        set((state) => {
          const existingOrders = Array.isArray(state.orders) ? state.orders : [];
          const existingIndex = existingOrders.findIndex((entry) => entry.id === resolvedOrder.id);
          const nextOrders = existingIndex >= 0
            ? existingOrders.map((entry) => (entry.id === resolvedOrder.id ? { ...entry, ...resolvedOrder } : entry))
            : [resolvedOrder, ...existingOrders];

          return {
            orders: nextOrders,
            ordersLastLoadedAt: Date.now(),
            ordersLastLoadedScope: state.ordersLastLoadedScope || (userId ? `user:${userId}` : 'all'),
          };
        });

        return resolvedOrder;
      },
      
      addOrder: async (order) => {
        try {
          const rawCustomInputs = (
            order?.customInputs !== undefined
              ? order.customInputs
              : (order?.orderFieldsValues || order?.orderFields || {})
          );
          const customInputsObject = (rawCustomInputs && typeof rawCustomInputs === 'object' && !Array.isArray(rawCustomInputs))
            ? rawCustomInputs
            : {};
          const orderFieldsValues = customInputsObject;
          const playerId = String(
            order?.playerId ||
            customInputsObject?.playerId ||
            customInputsObject?.player_id ||
            orderFieldsValues?.playerId ||
            orderFieldsValues?.uid ||
            ''
          ).trim();

          // Get current pricing and exchange rates for financial snapshot
          const currencies = await apiClient.system.currencies().catch(() => []);
          const products = await apiClient.products.list().catch(() => []);

          const product = products.find((p) => p.id === order.productId);
          const currencyCode = String(order.currencyCode || 'USD').toUpperCase();
          const userCurrency = currencies.find((c) => String(c.code || '').toUpperCase() === currencyCode) || { code: currencyCode, rate: 1 };

          // Calculate pricing snapshot
          const basePrice = Number(order.unitPriceBase || product?.basePriceCoins || product?.price || 0);
          const groupDiscount = 0; // TODO: Get from user group
          const unitPriceInAccountCurrency = Number(order.unitPrice || basePrice);
          const quantity = Number(order.quantity || 1);
          const finalPrice = Number(order.priceCoins || (unitPriceInAccountCurrency * quantity));

          if (!Number.isFinite(finalPrice) || finalPrice <= 0) {
            const err = new Error('Invalid order amount');
            err.code = 'INVALID_ORDER_AMOUNT';
            throw err;
          }

          const orderWithSnapshot = {
            ...order,
            playerId,
            customInputs: rawCustomInputs,
            orderFields: orderFieldsValues,
            orderFieldsValues,
            financialSnapshot: {
              originalCurrency: userCurrency.code,
              originalAmount: basePrice,
              exchangeRateAtExecution: Number(order.exchangeRateAtExecution || userCurrency.rate || 1),
              convertedAmountAtExecution: finalPrice,
              finalAmountAtExecution: finalPrice,
              pricingSnapshot: {
                basePrice,
                groupDiscount,
                unitPrice: unitPriceInAccountCurrency,
                finalPrice,
                currency: userCurrency.code,
              },
              feesSnapshot: {
                processingFee: 0,
                serviceFee: 0,
                totalFees: 0,
              },
            },
          };

          const created = await apiClient.orders.create(orderWithSnapshot);
          const createdOrder = created?.order || created || {};
          const localCustomerInput = orderWithSnapshot.customerInput || {};
          const serverCustomerInput = createdOrder?.customerInput || {};
          const nextOrder = {
            ...orderWithSnapshot,
            ...createdOrder,
            customInputs: createdOrder?.customInputs ?? orderWithSnapshot.customInputs,
            orderFields: createdOrder?.orderFields || createdOrder?.orderFieldsValues || orderWithSnapshot.orderFields,
            orderFieldsValues: createdOrder?.orderFieldsValues || createdOrder?.orderFields || orderWithSnapshot.orderFieldsValues,
            customerInput: {
              ...localCustomerInput,
              ...serverCustomerInput,
              values: serverCustomerInput?.values || localCustomerInput?.values,
              fieldsSnapshot: serverCustomerInput?.fieldsSnapshot || localCustomerInput?.fieldsSnapshot,
              quantitySnapshot: serverCustomerInput?.quantitySnapshot || localCustomerInput?.quantitySnapshot,
              verificationSnapshot: serverCustomerInput?.verificationSnapshot || localCustomerInput?.verificationSnapshot,
            },
            xenaVerificationSnapshot: createdOrder?.xenaVerificationSnapshot || orderWithSnapshot.xenaVerificationSnapshot,
          };

          set((state) => ({
            orders: [nextOrder, ...state.orders],
            ordersLastLoadedAt: Date.now(),
            ordersLastLoadedScope: state.ordersLastLoadedScope || `user:${nextOrder.userId}`,
          }));

          // Fire-and-forget: don't let a notification failure mask a successful order.
          try {
            useNotificationStore.getState().addNotification({
              title: 'طلب جديد',
              message: `تم إنشاء طلب جديد بواسطة ${nextOrder?.userName || nextOrder?.userId || 'عميل'}`,
              type: 'info',
              targetType: 'order',
              targetId: nextOrder?.id,
              orderId: nextOrder?.id,
              targetUrl: nextOrder?.id ? `/admin/orders?orderId=${encodeURIComponent(nextOrder.id)}` : '/admin/orders',
            });
          } catch (_notifError) {
            // Swallow — order was already created successfully.
          }

          return {
            order: nextOrder,
            updatedBalance: created?.updatedBalance,
          };
        } catch (err) {
          // Refetch products so the UI picks up the latest prices after a provider price jump.
          if (err?.code === 'PROVIDER_PRICE_INCREASED') {
            apiClient.products.list().catch(() => {});
            throw err;
          }

          console.error('Order submission error details:', err, err?.response?.data);
          throw err;
        }
      },

      updateOrderStatus: async (id, status, orderContext = null) => {
        const target = (get().orders || []).find((o) => o.id === id);
        const currentOrder = orderContext || target;
        if (!currentOrder) return;

        const normalizedStatus = normalizeManualOrderStatus(status);
        const currentActor = useAuthStore.getState().user || null;
        const actorRole = String(currentActor?.role || '').trim().toLowerCase();
        const isAdminActor = ['admin', 'supervisor', 'manager', 'moderator'].includes(actorRole);

        // Merge rejectionReason into the context so realApi can read it
        const contextWithReason = {
          ...currentOrder,
          rejectionReason: orderContext?.rejectionReason || null,
        };

        const updated = await apiClient.orders.updateStatus(id, normalizedStatus, contextWithReason);
        const nextOrder = updated || { ...currentOrder, status: normalizedStatus };
        if (isAdminActor) {
          nextOrder.updatedBy = currentActor?.id || currentActor?._id || nextOrder.updatedBy || null;
          nextOrder.updatedByName = currentActor?.name || nextOrder.updatedByName || '';
          nextOrder.reviewerName = currentActor?.name || nextOrder.reviewerName || '';
          nextOrder.reviewedBy = nextOrder.reviewedBy || currentActor?.id || currentActor?._id || null;
          nextOrder.approvedBy = ['completed', 'approved'].includes(normalizedStatus) ? (currentActor?.id || currentActor?._id || nextOrder.approvedBy || null) : nextOrder.approvedBy || null;
          nextOrder.rejectedBy = normalizedStatus === 'rejected' ? (currentActor?.id || currentActor?._id || nextOrder.rejectedBy || null) : nextOrder.rejectedBy || null;
          nextOrder.reviewedAt = new Date().toISOString();
        }
        set(state => ({
          orders: state.orders.map((o) => (
            o.id === id
              ? {
                  ...o,
                  ...nextOrder,
                  status: nextOrder.status || normalizedStatus,
                  rejectionReason: nextOrder.rejectionReason || orderContext?.rejectionReason || o.rejectionReason || null,
                }
              : o
          )),
          ordersLastLoadedAt: Date.now(),
        }));

        if (isAdminActor) {
          useAdminStore.getState().appendAdminActivity?.({
            action: `order_${normalizedStatus}`,
            title: normalizedStatus === 'completed' || normalizedStatus === 'approved' ? 'قبول طلب' : normalizedStatus === 'rejected' ? 'رفض طلب' : 'تحديث طلب',
            description: `${currentActor?.name || actorRole || 'مشرف'} ${normalizedStatus === 'rejected' ? 'رفض' : 'قبل/حدّث'} الطلب ${target?.id || id}`,
            actor: currentActor,
            entityType: 'order',
            entityId: target?.id || id,
            status: normalizedStatus,
            source: 'order_review',
          });
        }

        if (useAdminStore.getState().loadUsers) {
          await useAdminStore.getState().loadUsers();
        }

        if (useAuthStore.getState().refreshProfile) {
          await useAuthStore.getState().refreshProfile();
        }

        if (normalizedStatus === 'completed') {
          useNotificationStore.getState().addNotification({
            title: 'قبول طلب',
            message: `تم قبول الطلب ${target?.id || id}`,
            type: 'success',
            targetType: 'order',
            targetId: target?.id || id,
            orderId: target?.id || id,
            targetUrl: `/orders?orderId=${encodeURIComponent(target?.id || id)}`,
          });
        } else if (normalizedStatus === 'rejected') {
          useNotificationStore.getState().addNotification({
            title: 'رفض طلب',
            message: `تم رفض الطلب ${target?.id || id}`,
            type: 'warning',
            targetType: 'order',
            targetId: target?.id || id,
            orderId: target?.id || id,
            targetUrl: `/orders?orderId=${encodeURIComponent(target?.id || id)}`,
          });
        } else {
          useNotificationStore.getState().addNotification({
            title: 'تحديث حالة الطلب',
            message: `تم تحديث الطلب ${target?.id || id} إلى ${getManualOrderStatusLabel(normalizedStatus)}`,
            type: 'info',
            targetType: 'order',
            targetId: target?.id || id,
            orderId: target?.id || id,
            targetUrl: `/orders?orderId=${encodeURIComponent(target?.id || id)}`,
          });
        }

        return nextOrder;
      },

      syncOrderSupplierStatus: async (id, actor) => {
        const synced = await apiClient.orders.syncSupplierStatus(id, actor || null);
        if (!synced) return null;
        set((state) => ({
          orders: (state.orders || []).map((o) => (o.id === id ? { ...o, ...synced } : o)),
          ordersLastLoadedAt: Date.now(),
        }));
        return synced;
      }
}));

export default useOrderStore;
