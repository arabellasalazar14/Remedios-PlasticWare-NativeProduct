import { formatPayment, formatPeso, getStatusMeta } from '../utils/format.js';
import StatusPanel from './StatusPanel.jsx';
import ReceiptBreakdown from './ReceiptBreakdown.jsx';

const ReceiptModal = ({ order, items, onClose, onCancel, cancelling }) => {
  const meta = getStatusMeta(order.order_status);

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-header">
          <h2>Order {order.order_no}</h2>
          <button type="button" className="icon-close" onClick={onClose} title="Close">&times;</button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontSize: 13, color: 'var(--text-light)' }}>Customer</div>
              <div style={{ fontWeight: 600 }}>{order.customer_name || '—'}</div>
            </div>
            <span className={`status-badge ${meta.badgeClass}`}>{meta.label}</span>
          </div>
          <StatusPanel order={order} />
          <ReceiptBreakdown order={order} items={items} />
        </div>
        <div className="modal-footer">
          {onCancel && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ color: '#9b2c1b', borderColor: '#e8c4be', marginRight: 'auto' }}
              disabled={cancelling}
              onClick={onCancel}
            >
              {cancelling ? 'Cancelling…' : '✕ Cancel Order'}
            </button>
          )}
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
};

export default ReceiptModal;
