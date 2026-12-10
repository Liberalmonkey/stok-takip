-- Phase 7 hardening: advisor findings.
--
-- 1. multiple_permissive_policies: settings tables used one FOR ALL write policy next to the
--    SELECT policy, so SELECT evaluated two policies. Split writes into insert/update/delete.
-- 2. unindexed_foreign_keys: cover FKs used by joins, cascades and same-org checks.
--    User reference columns (*_by -> auth.users) are left unindexed on purpose: they are only
--    read for display and users are almost never deleted.
-- 3. authenticated_security_definer_function_executable (accepted): every public SECURITY DEFINER
--    RPC checks membership/permissions itself (private.assert_* / has_perm); see tests/db.

do $$
declare
  t text;
  rec record;
begin
  for rec in
    select * from (values
      ('branches', 'settings.manage'),
      ('warehouses', 'settings.manage'),
      ('locations', 'settings.manage'),
      ('tax_rates', 'settings.manage'),
      ('custom_field_definitions', 'settings.manage')
    ) as v(tbl, perm)
  loop
    t := rec.tbl;
    execute format('drop policy if exists %1$s_write on public.%1$s', t);
    execute format(
      'create policy %1$s_insert on public.%1$s for insert to authenticated
         with check ((select private.has_perm(org_id, %2$L)))', t, rec.perm);
    execute format(
      'create policy %1$s_update on public.%1$s for update to authenticated
         using ((select private.has_perm(org_id, %2$L)))
         with check ((select private.has_perm(org_id, %2$L)))', t, rec.perm);
    execute format(
      'create policy %1$s_delete on public.%1$s for delete to authenticated
         using ((select private.has_perm(org_id, %2$L)))', t, rec.perm);
  end loop;
end;
$$;

-- Foreign key indexes.
create index if not exists cost_layers_variant_id_idx on public.cost_layers (variant_id);
create index if not exists cost_layers_warehouse_id_idx on public.cost_layers (warehouse_id);
create index if not exists goods_receipt_lines_location_id_idx on public.goods_receipt_lines (location_id);
create index if not exists goods_receipt_lines_lot_id_idx on public.goods_receipt_lines (lot_id);
create index if not exists goods_receipt_lines_org_id_idx on public.goods_receipt_lines (org_id);
create index if not exists goods_receipt_lines_po_line_id_idx on public.goods_receipt_lines (po_line_id);
create index if not exists goods_receipt_lines_variant_id_idx on public.goods_receipt_lines (variant_id);
create index if not exists goods_receipts_warehouse_id_idx on public.goods_receipts (warehouse_id);
create index if not exists invoice_lines_org_id_idx on public.invoice_lines (org_id);
create index if not exists invoice_lines_po_line_id_idx on public.invoice_lines (po_line_id);
create index if not exists invoice_lines_so_line_id_idx on public.invoice_lines (so_line_id);
create index if not exists invoice_lines_variant_id_idx on public.invoice_lines (variant_id);
create index if not exists invoices_po_id_idx on public.invoices (po_id);
create index if not exists invoices_so_id_idx on public.invoices (so_id);
create index if not exists payments_partner_id_idx on public.payments (partner_id);
create index if not exists product_barcodes_uom_id_idx on public.product_barcodes (uom_id);
create index if not exists product_media_variant_id_idx on public.product_media (variant_id);
create index if not exists products_base_uom_id_idx on public.products (base_uom_id);
create index if not exists products_tax_rate_id_idx on public.products (tax_rate_id);
create index if not exists purchase_order_lines_org_id_idx on public.purchase_order_lines (org_id);
create index if not exists purchase_orders_warehouse_id_idx on public.purchase_orders (warehouse_id);
create index if not exists reorder_alerts_warehouse_id_idx on public.reorder_alerts (warehouse_id);
create index if not exists return_lines_location_id_idx on public.return_lines (location_id);
create index if not exists return_lines_lot_id_idx on public.return_lines (lot_id);
create index if not exists return_lines_org_id_idx on public.return_lines (org_id);
create index if not exists return_lines_po_line_id_idx on public.return_lines (po_line_id);
create index if not exists return_lines_so_line_id_idx on public.return_lines (so_line_id);
create index if not exists return_lines_variant_id_idx on public.return_lines (variant_id);
create index if not exists returns_partner_id_idx on public.returns (partner_id);
create index if not exists returns_po_id_idx on public.returns (po_id);
create index if not exists returns_so_id_idx on public.returns (so_id);
create index if not exists returns_warehouse_id_idx on public.returns (warehouse_id);
create index if not exists sales_order_lines_org_id_idx on public.sales_order_lines (org_id);
create index if not exists sales_orders_warehouse_id_idx on public.sales_orders (warehouse_id);
create index if not exists serials_lot_id_idx on public.serials (lot_id);
create index if not exists serials_variant_id_idx on public.serials (variant_id);
create index if not exists shipment_lines_location_id_idx on public.shipment_lines (location_id);
create index if not exists shipment_lines_lot_id_idx on public.shipment_lines (lot_id);
create index if not exists shipment_lines_org_id_idx on public.shipment_lines (org_id);
create index if not exists shipment_lines_variant_id_idx on public.shipment_lines (variant_id);
create index if not exists shipments_warehouse_id_idx on public.shipments (warehouse_id);
create index if not exists stock_costs_variant_id_idx on public.stock_costs (variant_id);
create index if not exists stock_count_lines_location_id_idx on public.stock_count_lines (location_id);
create index if not exists stock_count_lines_lot_id_idx on public.stock_count_lines (lot_id);
create index if not exists stock_count_lines_org_id_idx on public.stock_count_lines (org_id);
create index if not exists stock_count_lines_variant_id_idx on public.stock_count_lines (variant_id);
create index if not exists stock_counts_warehouse_id_idx on public.stock_counts (warehouse_id);
create index if not exists stock_document_lines_location_id_idx on public.stock_document_lines (location_id);
create index if not exists stock_document_lines_lot_id_idx on public.stock_document_lines (lot_id);
create index if not exists stock_document_lines_org_id_idx on public.stock_document_lines (org_id);
create index if not exists stock_document_lines_variant_id_idx on public.stock_document_lines (variant_id);
create index if not exists stock_levels_location_id_idx on public.stock_levels (location_id);
create index if not exists stock_levels_lot_id_idx on public.stock_levels (lot_id);
create index if not exists stock_levels_warehouse_id_idx on public.stock_levels (warehouse_id);
create index if not exists stock_movements_serial_id_idx on public.stock_movements (serial_id);
create index if not exists stock_movements_variant_id_idx on public.stock_movements (variant_id);
create index if not exists stock_transfer_lines_from_location_id_idx on public.stock_transfer_lines (from_location_id);
create index if not exists stock_transfer_lines_lot_id_idx on public.stock_transfer_lines (lot_id);
create index if not exists stock_transfer_lines_org_id_idx on public.stock_transfer_lines (org_id);
create index if not exists stock_transfer_lines_to_location_id_idx on public.stock_transfer_lines (to_location_id);
create index if not exists stock_transfer_lines_variant_id_idx on public.stock_transfer_lines (variant_id);
create index if not exists stock_transfers_from_warehouse_id_idx on public.stock_transfers (from_warehouse_id);
create index if not exists stock_transfers_to_warehouse_id_idx on public.stock_transfers (to_warehouse_id);
create index if not exists uom_conversions_from_uom_id_idx on public.uom_conversions (from_uom_id);
create index if not exists uom_conversions_to_uom_id_idx on public.uom_conversions (to_uom_id);
create index if not exists uom_conversions_variant_id_idx on public.uom_conversions (variant_id);

-- ---------------------------------------------------------------------------
-- Saved views: a named URL query (filters/sort/page size) for a list page.
-- Private to the creator unless shared with the organization.
-- ---------------------------------------------------------------------------
create table public.saved_views (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  table_key text not null check (table_key ~ '^[a-z0-9_/-]{1,64}$'),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  query text not null default '' check (char_length(query) <= 2000),
  is_shared boolean not null default false,
  created_at timestamptz not null default now(),
  unique (org_id, user_id, table_key, name)
);
create index saved_views_org_table_idx on public.saved_views (org_id, table_key);
create index saved_views_user_id_idx on public.saved_views (user_id);
alter table public.saved_views enable row level security;

create policy saved_views_select on public.saved_views for select to authenticated
  using (
    org_id in (select private.user_org_ids())
    and (user_id = (select auth.uid()) or is_shared)
  );
create policy saved_views_insert on public.saved_views for insert to authenticated
  with check (user_id = (select auth.uid()) and org_id in (select private.user_org_ids()));
create policy saved_views_update on public.saved_views for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and org_id in (select private.user_org_ids()));
create policy saved_views_delete on public.saved_views for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on public.saved_views from anon;
grant select, insert, update, delete on public.saved_views to authenticated;
