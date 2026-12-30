type Confirmation = {
    status: string;
    payment_status: string;
    payment_id: string | null;
};

export function isConfirmedOrder(order: Confirmation) {
    if (['cancelled', 'refunded', 'returned'].includes(order.status)) return false;
    if (order.payment_status === 'completed') return true;
    return order.payment_status === 'pending' && !!order.payment_id?.startsWith('COD_')
        && ['processing', 'confirmed', 'shipped', 'delivered'].includes(order.status);
}
