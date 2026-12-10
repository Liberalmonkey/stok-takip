export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          at: string
          id: number
          new_data: Json | null
          old_data: Json | null
          org_id: string
          record_id: string | null
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          org_id: string
          record_id?: string | null
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          at?: string
          id?: never
          new_data?: Json | null
          old_data?: Json | null
          org_id?: string
          record_id?: string | null
          table_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      branches: {
        Row: {
          address: NonNullable<Json>
          archived_at: string | null
          code: string
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: NonNullable<Json>
          archived_at?: string | null
          code: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          address?: NonNullable<Json>
          archived_at?: string | null
          code?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "branches_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      brands: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "brands_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          name: string
          org_id: string
          parent_id: string | null
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name: string
          org_id: string
          parent_id?: string | null
          sort?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          parent_id?: string | null
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "categories_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      cost_layers: {
        Row: {
          id: string
          org_id: string
          original_qty: number
          receipt_movement_id: string
          received_at: string
          remaining_qty: number
          unit_cost: number
          variant_id: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          org_id: string
          original_qty: number
          receipt_movement_id: string
          received_at: string
          remaining_qty: number
          unit_cost: number
          variant_id: string
          warehouse_id: string
        }
        Update: {
          id?: string
          org_id?: string
          original_qty?: number
          receipt_movement_id?: string
          received_at?: string
          remaining_qty?: number
          unit_cost?: number
          variant_id?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cost_layers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_layers_receipt_movement_id_fkey"
            columns: ["receipt_movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_layers_receipt_movement_id_fkey"
            columns: ["receipt_movement_id"]
            isOneToOne: false
            referencedRelation: "v_stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_layers_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_layers_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_field_definitions: {
        Row: {
          archived_at: string | null
          created_at: string
          entity: Database["public"]["Enums"]["custom_field_entity"]
          field_type: Database["public"]["Enums"]["custom_field_type"]
          id: string
          key: string
          label: NonNullable<Json>
          options: NonNullable<Json>
          org_id: string
          required: boolean
          sort: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          entity: Database["public"]["Enums"]["custom_field_entity"]
          field_type?: Database["public"]["Enums"]["custom_field_type"]
          id?: string
          key: string
          label?: NonNullable<Json>
          options?: NonNullable<Json>
          org_id: string
          required?: boolean
          sort?: number
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          entity?: Database["public"]["Enums"]["custom_field_entity"]
          field_type?: Database["public"]["Enums"]["custom_field_type"]
          id?: string
          key?: string
          label?: NonNullable<Json>
          options?: NonNullable<Json>
          org_id?: string
          required?: boolean
          sort?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_field_definitions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      document_sequences: {
        Row: {
          doc_type: string
          next_value: number
          org_id: string
          padding: number
          prefix: string
        }
        ComputedFields: never
        Insert: {
          doc_type: string
          next_value?: number
          org_id: string
          padding?: number
          prefix: string
        }
        Update: {
          doc_type?: string
          next_value?: number
          org_id?: string
          padding?: number
          prefix?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_sequences_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipt_lines: {
        Row: {
          id: string
          location_id: string
          lot_id: string | null
          org_id: string
          po_line_id: string
          qty: number
          receipt_id: string
          serial_nos: string[] | null
          total_cost: number
          unit_cost: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          location_id: string
          lot_id?: string | null
          org_id: string
          po_line_id: string
          qty: number
          receipt_id: string
          serial_nos?: string[] | null
          total_cost: number
          unit_cost: number
          variant_id: string
        }
        Update: {
          id?: string
          location_id?: string
          lot_id?: string | null
          org_id?: string
          po_line_id?: string
          qty?: number
          receipt_id?: string
          serial_nos?: string[] | null
          total_cost?: number
          unit_cost?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipt_lines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_po_line_id_fkey"
            columns: ["po_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "goods_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipt_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      goods_receipts: {
        Row: {
          id: string
          idempotency_key: string | null
          note: string | null
          number: string
          org_id: string
          po_id: string
          posted_at: string
          posted_by: string | null
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          idempotency_key?: string | null
          note?: string | null
          number: string
          org_id: string
          po_id: string
          posted_at?: string
          posted_by?: string | null
          warehouse_id: string
        }
        Update: {
          id?: string
          idempotency_key?: string | null
          note?: string | null
          number?: string
          org_id?: string
          po_id?: string
          posted_at?: string
          posted_by?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "goods_receipts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipts_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goods_receipts_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      invitations: {
        Row: {
          accepted_at: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          description: string
          discount_pct: number
          id: string
          invoice_id: string
          line_net: number | null
          line_no: number
          line_tax: number | null
          org_id: string
          po_line_id: string | null
          qty: number
          so_line_id: string | null
          tax_rate: number
          unit_price: number
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          description: string
          discount_pct?: number
          id?: string
          invoice_id: string
          line_net?: never
          line_no: number
          line_tax?: never
          org_id: string
          po_line_id?: string | null
          qty: number
          so_line_id?: string | null
          tax_rate?: number
          unit_price?: number
          variant_id?: string | null
        }
        Update: {
          description?: string
          discount_pct?: number
          id?: string
          invoice_id?: string
          line_net?: never
          line_no?: number
          line_tax?: never
          org_id?: string
          po_line_id?: string | null
          qty?: number
          so_line_id?: string | null
          tax_rate?: number
          unit_price?: number
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_po_line_id_fkey"
            columns: ["po_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_so_line_id_fkey"
            columns: ["so_line_id"]
            isOneToOne: false
            referencedRelation: "sales_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          created_at: string
          created_by: string | null
          currency: string
          due_date: string | null
          exchange_rate: number
          id: string
          issue_date: string
          issued_at: string | null
          notes: string | null
          number: string
          org_id: string
          paid_total: number
          partner_id: string
          partner_ref: string | null
          po_id: string | null
          so_id: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          subtotal: number
          tax_total: number
          total: number
          type: Database["public"]["Enums"]["invoice_type"]
          updated_at: string
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          currency: string
          due_date?: string | null
          exchange_rate?: number
          id?: string
          issue_date?: string
          issued_at?: string | null
          notes?: string | null
          number: string
          org_id: string
          paid_total?: number
          partner_id: string
          partner_ref?: string | null
          po_id?: string | null
          so_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          tax_total?: number
          total?: number
          type: Database["public"]["Enums"]["invoice_type"]
          updated_at?: string
          voided_at?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          currency?: string
          due_date?: string | null
          exchange_rate?: number
          id?: string
          issue_date?: string
          issued_at?: string | null
          notes?: string | null
          number?: string
          org_id?: string
          paid_total?: number
          partner_id?: string
          partner_ref?: string | null
          po_id?: string | null
          so_id?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          subtotal?: number
          tax_total?: number
          total?: number
          type?: Database["public"]["Enums"]["invoice_type"]
          updated_at?: string
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_so_id_fkey"
            columns: ["so_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          id: string
          is_default: boolean
          is_pickable: boolean
          name: string | null
          org_id: string
          parent_id: string | null
          sort: number
          type: Database["public"]["Enums"]["location_type"]
          updated_at: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          id?: string
          is_default?: boolean
          is_pickable?: boolean
          name?: string | null
          org_id: string
          parent_id?: string | null
          sort?: number
          type?: Database["public"]["Enums"]["location_type"]
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          id?: string
          is_default?: boolean
          is_pickable?: boolean
          name?: string | null
          org_id?: string
          parent_id?: string | null
          sort?: number
          type?: Database["public"]["Enums"]["location_type"]
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "locations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "locations_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      lots: {
        Row: {
          created_at: string
          expiry_date: string | null
          id: string
          lot_no: string
          mfg_date: string | null
          org_id: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expiry_date?: string | null
          id?: string
          lot_no: string
          mfg_date?: string | null
          org_id: string
          variant_id: string
        }
        Update: {
          created_at?: string
          expiry_date?: string | null
          id?: string
          lot_no?: string
          mfg_date?: string | null
          org_id?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lots_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lots_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          branch_ids: string[] | null
          created_at: string
          id: string
          org_id: string
          role: Database["public"]["Enums"]["org_role"]
          status: Database["public"]["Enums"]["membership_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_ids?: string[] | null
          created_at?: string
          id?: string
          org_id: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          branch_ids?: string[] | null
          created_at?: string
          id?: string
          org_id?: string
          role?: Database["public"]["Enums"]["org_role"]
          status?: Database["public"]["Enums"]["membership_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          archived_at: string | null
          base_currency: string
          created_at: string
          created_by: string | null
          id: string
          industry_preset: Database["public"]["Enums"]["industry_preset"]
          locale: string
          name: string
          settings: NonNullable<Json>
          slug: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          base_currency?: string
          created_at?: string
          created_by?: string | null
          id?: string
          industry_preset?: Database["public"]["Enums"]["industry_preset"]
          locale?: string
          name: string
          settings?: NonNullable<Json>
          slug: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          base_currency?: string
          created_at?: string
          created_by?: string | null
          id?: string
          industry_preset?: Database["public"]["Enums"]["industry_preset"]
          locale?: string
          name?: string
          settings?: NonNullable<Json>
          slug?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      partners: {
        Row: {
          address: NonNullable<Json>
          archived_at: string | null
          code: string | null
          contact_name: string | null
          created_at: string
          created_by: string | null
          credit_limit: number | null
          currency: string
          custom: NonNullable<Json>
          email: string | null
          id: string
          is_customer: boolean
          is_supplier: boolean
          kind: Database["public"]["Enums"]["partner_kind"]
          name: string
          notes: string | null
          org_id: string
          payment_terms_days: number
          phone: string | null
          tax_no: string | null
          tax_office: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: NonNullable<Json>
          archived_at?: string | null
          code?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          credit_limit?: number | null
          currency?: string
          custom?: NonNullable<Json>
          email?: string | null
          id?: string
          is_customer?: boolean
          is_supplier?: boolean
          kind?: Database["public"]["Enums"]["partner_kind"]
          name: string
          notes?: string | null
          org_id: string
          payment_terms_days?: number
          phone?: string | null
          tax_no?: string | null
          tax_office?: string | null
          updated_at?: string
        }
        Update: {
          address?: NonNullable<Json>
          archived_at?: string | null
          code?: string | null
          contact_name?: string | null
          created_at?: string
          created_by?: string | null
          credit_limit?: number | null
          currency?: string
          custom?: NonNullable<Json>
          email?: string | null
          id?: string
          is_customer?: boolean
          is_supplier?: boolean
          kind?: Database["public"]["Enums"]["partner_kind"]
          name?: string
          notes?: string | null
          org_id?: string
          payment_terms_days?: number
          phone?: string | null
          tax_no?: string | null
          tax_office?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "partners_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          currency: string
          id: string
          idempotency_key: string | null
          invoice_id: string
          method: Database["public"]["Enums"]["payment_method"]
          note: string | null
          number: string
          org_id: string
          paid_at: string
          partner_id: string
          reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          currency: string
          id?: string
          idempotency_key?: string | null
          invoice_id: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          number: string
          org_id: string
          paid_at?: string
          partner_id: string
          reference?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          currency?: string
          id?: string
          idempotency_key?: string | null
          invoice_id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          number?: string
          org_id?: string
          paid_at?: string
          partner_id?: string
          reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      product_barcodes: {
        Row: {
          barcode: string
          created_at: string
          id: string
          is_primary: boolean
          org_id: string
          pack_qty: number
          symbology: Database["public"]["Enums"]["barcode_symbology"]
          uom_id: string | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          barcode: string
          created_at?: string
          id?: string
          is_primary?: boolean
          org_id: string
          pack_qty?: number
          symbology?: Database["public"]["Enums"]["barcode_symbology"]
          uom_id?: string | null
          variant_id: string
        }
        Update: {
          barcode?: string
          created_at?: string
          id?: string
          is_primary?: boolean
          org_id?: string
          pack_qty?: number
          symbology?: Database["public"]["Enums"]["barcode_symbology"]
          uom_id?: string | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_barcodes_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_barcodes_uom_id_fkey"
            columns: ["uom_id"]
            isOneToOne: false
            referencedRelation: "uoms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_barcodes_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_media: {
        Row: {
          created_at: string
          id: string
          org_id: string
          product_id: string
          sort: number
          storage_path: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          org_id: string
          product_id: string
          sort?: number
          storage_path: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          org_id?: string
          product_id?: string
          sort?: number
          storage_path?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "product_media_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_media_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      product_variants: {
        Row: {
          archived_at: string | null
          cost_price: number
          created_at: string
          custom: NonNullable<Json>
          dims: NonNullable<Json>
          id: string
          is_active: boolean
          is_default: boolean
          max_qty: number | null
          min_qty: number | null
          name: string | null
          option_values: NonNullable<Json>
          org_id: string
          product_id: string
          reorder_point: number
          reorder_qty: number
          sale_price: number
          sku: string
          sort: number
          updated_at: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          cost_price?: number
          created_at?: string
          custom?: NonNullable<Json>
          dims?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_default?: boolean
          max_qty?: number | null
          min_qty?: number | null
          name?: string | null
          option_values?: NonNullable<Json>
          org_id: string
          product_id: string
          reorder_point?: number
          reorder_qty?: number
          sale_price?: number
          sku: string
          sort?: number
          updated_at?: string
          weight_kg?: number | null
        }
        Update: {
          archived_at?: string | null
          cost_price?: number
          created_at?: string
          custom?: NonNullable<Json>
          dims?: NonNullable<Json>
          id?: string
          is_active?: boolean
          is_default?: boolean
          max_qty?: number | null
          min_qty?: number | null
          name?: string | null
          option_values?: NonNullable<Json>
          org_id?: string
          product_id?: string
          reorder_point?: number
          reorder_qty?: number
          sale_price?: number
          sku?: string
          sort?: number
          updated_at?: string
          weight_kg?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          archived_at: string | null
          attributes: NonNullable<Json>
          base_uom_id: string
          brand_id: string | null
          category_id: string | null
          created_at: string
          created_by: string | null
          custom: NonNullable<Json>
          description: string | null
          id: string
          is_active: boolean
          name: string
          org_id: string
          tax_rate_id: string | null
          track_expiry: boolean
          tracking: Database["public"]["Enums"]["tracking_type"]
          type: Database["public"]["Enums"]["product_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          attributes?: NonNullable<Json>
          base_uom_id: string
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          custom?: NonNullable<Json>
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          org_id: string
          tax_rate_id?: string | null
          track_expiry?: boolean
          tracking?: Database["public"]["Enums"]["tracking_type"]
          type?: Database["public"]["Enums"]["product_type"]
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          attributes?: NonNullable<Json>
          base_uom_id?: string
          brand_id?: string | null
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          custom?: NonNullable<Json>
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          org_id?: string
          tax_rate_id?: string | null
          track_expiry?: boolean
          tracking?: Database["public"]["Enums"]["tracking_type"]
          type?: Database["public"]["Enums"]["product_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_base_uom_id_fkey"
            columns: ["base_uom_id"]
            isOneToOne: false
            referencedRelation: "uoms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_brand_id_fkey"
            columns: ["brand_id"]
            isOneToOne: false
            referencedRelation: "brands"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_tax_rate_id_fkey"
            columns: ["tax_rate_id"]
            isOneToOne: false
            referencedRelation: "tax_rates"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          created_at: string
          full_name: string | null
          id: string
          locale: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          locale?: string
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          locale?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_order_lines: {
        Row: {
          description: string | null
          discount_pct: number
          id: string
          invoiced_qty: number
          line_net: number | null
          line_no: number
          line_tax: number | null
          org_id: string
          po_id: string
          qty: number
          received_qty: number
          returned_qty: number
          tax_rate: number
          unit_price: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          discount_pct?: number
          id?: string
          invoiced_qty?: number
          line_net?: never
          line_no: number
          line_tax?: never
          org_id: string
          po_id: string
          qty: number
          received_qty?: number
          returned_qty?: number
          tax_rate?: number
          unit_price?: number
          variant_id: string
        }
        Update: {
          description?: string | null
          discount_pct?: number
          id?: string
          invoiced_qty?: number
          line_net?: never
          line_no?: number
          line_tax?: never
          org_id?: string
          po_id?: string
          qty?: number
          received_qty?: number
          returned_qty?: number
          tax_rate?: number
          unit_price?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          exchange_rate: number
          expected_date: string | null
          id: string
          notes: string | null
          number: string
          order_date: string
          ordered_at: string | null
          org_id: string
          status: Database["public"]["Enums"]["po_status"]
          subtotal: number
          supplier_id: string
          supplier_ref: string | null
          tax_total: number
          total: number
          updated_at: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency: string
          exchange_rate?: number
          expected_date?: string | null
          id?: string
          notes?: string | null
          number: string
          order_date?: string
          ordered_at?: string | null
          org_id: string
          status?: Database["public"]["Enums"]["po_status"]
          subtotal?: number
          supplier_id: string
          supplier_ref?: string | null
          tax_total?: number
          total?: number
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          exchange_rate?: number
          expected_date?: string | null
          id?: string
          notes?: string | null
          number?: string
          order_date?: string
          ordered_at?: string | null
          org_id?: string
          status?: Database["public"]["Enums"]["po_status"]
          subtotal?: number
          supplier_id?: string
          supplier_ref?: string | null
          tax_total?: number
          total?: number
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      reorder_alerts: {
        Row: {
          available: number
          id: string
          org_id: string
          reorder_point: number
          resolved_at: string | null
          triggered_at: string
          variant_id: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          available: number
          id?: string
          org_id: string
          reorder_point: number
          resolved_at?: string | null
          triggered_at?: string
          variant_id: string
          warehouse_id: string
        }
        Update: {
          available?: number
          id?: string
          org_id?: string
          reorder_point?: number
          resolved_at?: string | null
          triggered_at?: string
          variant_id?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reorder_alerts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reorder_alerts_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reorder_alerts_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      return_lines: {
        Row: {
          disposition: Database["public"]["Enums"]["return_disposition"]
          id: string
          line_no: number
          location_id: string
          lot_id: string | null
          org_id: string
          po_line_id: string | null
          qty: number
          return_id: string
          serial_nos: string[] | null
          so_line_id: string | null
          total_cost: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          disposition?: Database["public"]["Enums"]["return_disposition"]
          id?: string
          line_no: number
          location_id: string
          lot_id?: string | null
          org_id: string
          po_line_id?: string | null
          qty: number
          return_id: string
          serial_nos?: string[] | null
          so_line_id?: string | null
          total_cost?: number
          variant_id: string
        }
        Update: {
          disposition?: Database["public"]["Enums"]["return_disposition"]
          id?: string
          line_no?: number
          location_id?: string
          lot_id?: string | null
          org_id?: string
          po_line_id?: string | null
          qty?: number
          return_id?: string
          serial_nos?: string[] | null
          so_line_id?: string | null
          total_cost?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "return_lines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_lines_po_line_id_fkey"
            columns: ["po_line_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_lines_return_id_fkey"
            columns: ["return_id"]
            isOneToOne: false
            referencedRelation: "returns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_lines_so_line_id_fkey"
            columns: ["so_line_id"]
            isOneToOne: false
            referencedRelation: "sales_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "return_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      returns: {
        Row: {
          direction: Database["public"]["Enums"]["return_direction"]
          id: string
          idempotency_key: string | null
          number: string
          org_id: string
          partner_id: string
          po_id: string | null
          posted_at: string
          posted_by: string | null
          reason: string | null
          so_id: string | null
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          direction: Database["public"]["Enums"]["return_direction"]
          id?: string
          idempotency_key?: string | null
          number: string
          org_id: string
          partner_id: string
          po_id?: string | null
          posted_at?: string
          posted_by?: string | null
          reason?: string | null
          so_id?: string | null
          warehouse_id: string
        }
        Update: {
          direction?: Database["public"]["Enums"]["return_direction"]
          id?: string
          idempotency_key?: string | null
          number?: string
          org_id?: string
          partner_id?: string
          po_id?: string | null
          posted_at?: string
          posted_by?: string | null
          reason?: string | null
          so_id?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "returns_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_po_id_fkey"
            columns: ["po_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_so_id_fkey"
            columns: ["so_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "returns_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_order_lines: {
        Row: {
          description: string | null
          discount_pct: number
          id: string
          invoiced_qty: number
          line_net: number | null
          line_no: number
          line_tax: number | null
          org_id: string
          qty: number
          reserved_qty: number
          returned_qty: number
          shipped_qty: number
          so_id: string
          tax_rate: number
          unit_price: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          discount_pct?: number
          id?: string
          invoiced_qty?: number
          line_net?: never
          line_no: number
          line_tax?: never
          org_id: string
          qty: number
          reserved_qty?: number
          returned_qty?: number
          shipped_qty?: number
          so_id: string
          tax_rate?: number
          unit_price?: number
          variant_id: string
        }
        Update: {
          description?: string | null
          discount_pct?: number
          id?: string
          invoiced_qty?: number
          line_net?: never
          line_no?: number
          line_tax?: never
          org_id?: string
          qty?: number
          reserved_qty?: number
          returned_qty?: number
          shipped_qty?: number
          so_id?: string
          tax_rate?: number
          unit_price?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_order_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_lines_so_id_fkey"
            columns: ["so_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_order_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_orders: {
        Row: {
          closed_at: string | null
          confirmed_at: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_id: string
          customer_ref: string | null
          delivery_date: string | null
          exchange_rate: number
          id: string
          notes: string | null
          number: string
          order_date: string
          org_id: string
          status: Database["public"]["Enums"]["so_status"]
          subtotal: number
          tax_total: number
          total: number
          updated_at: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency: string
          customer_id: string
          customer_ref?: string | null
          delivery_date?: string | null
          exchange_rate?: number
          id?: string
          notes?: string | null
          number: string
          order_date?: string
          org_id: string
          status?: Database["public"]["Enums"]["so_status"]
          subtotal?: number
          tax_total?: number
          total?: number
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          closed_at?: string | null
          confirmed_at?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_id?: string
          customer_ref?: string | null
          delivery_date?: string | null
          exchange_rate?: number
          id?: string
          notes?: string | null
          number?: string
          order_date?: string
          org_id?: string
          status?: Database["public"]["Enums"]["so_status"]
          subtotal?: number
          tax_total?: number
          total?: number
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_orders_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_orders_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_views: {
        Row: {
          created_at: string
          id: string
          is_shared: boolean
          name: string
          org_id: string
          query: string
          table_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_shared?: boolean
          name: string
          org_id: string
          query?: string
          table_key: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_shared?: boolean
          name?: string
          org_id?: string
          query?: string
          table_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_views_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      serials: {
        Row: {
          created_at: string
          id: string
          location_id: string | null
          lot_id: string | null
          org_id: string
          serial_no: string
          status: Database["public"]["Enums"]["serial_status"]
          updated_at: string
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id?: string | null
          lot_id?: string | null
          org_id: string
          serial_no: string
          status?: Database["public"]["Enums"]["serial_status"]
          updated_at?: string
          variant_id: string
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string | null
          lot_id?: string | null
          org_id?: string
          serial_no?: string
          status?: Database["public"]["Enums"]["serial_status"]
          updated_at?: string
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "serials_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "serials_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "serials_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "serials_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      shipment_lines: {
        Row: {
          id: string
          location_id: string
          lot_id: string | null
          org_id: string
          qty: number
          serial_nos: string[] | null
          shipment_id: string
          so_line_id: string
          total_cost: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          location_id: string
          lot_id?: string | null
          org_id: string
          qty: number
          serial_nos?: string[] | null
          shipment_id: string
          so_line_id: string
          total_cost: number
          variant_id: string
        }
        Update: {
          id?: string
          location_id?: string
          lot_id?: string | null
          org_id?: string
          qty?: number
          serial_nos?: string[] | null
          shipment_id?: string
          so_line_id?: string
          total_cost?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipment_lines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_lines_shipment_id_fkey"
            columns: ["shipment_id"]
            isOneToOne: false
            referencedRelation: "shipments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_lines_so_line_id_fkey"
            columns: ["so_line_id"]
            isOneToOne: false
            referencedRelation: "sales_order_lines"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipment_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      shipments: {
        Row: {
          carrier: string | null
          id: string
          idempotency_key: string | null
          note: string | null
          number: string
          org_id: string
          posted_at: string
          posted_by: string | null
          so_id: string
          tracking_no: string | null
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          carrier?: string | null
          id?: string
          idempotency_key?: string | null
          note?: string | null
          number: string
          org_id: string
          posted_at?: string
          posted_by?: string | null
          so_id: string
          tracking_no?: string | null
          warehouse_id: string
        }
        Update: {
          carrier?: string | null
          id?: string
          idempotency_key?: string | null
          note?: string | null
          number?: string
          org_id?: string
          posted_at?: string
          posted_by?: string | null
          so_id?: string
          tracking_no?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shipments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_so_id_fkey"
            columns: ["so_id"]
            isOneToOne: false
            referencedRelation: "sales_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shipments_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_costs: {
        Row: {
          avg_cost: number
          org_id: string
          qty: number
          reserved: number
          updated_at: string
          variant_id: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          avg_cost?: number
          org_id: string
          qty?: number
          reserved?: number
          updated_at?: string
          variant_id: string
          warehouse_id: string
        }
        Update: {
          avg_cost?: number
          org_id?: string
          qty?: number
          reserved?: number
          updated_at?: string
          variant_id?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_costs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_costs_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_costs_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_count_lines: {
        Row: {
          count_id: string
          counted_at: string | null
          counted_by: string | null
          counted_qty: number | null
          id: string
          location_id: string
          lot_id: string | null
          lot_key: string | null
          org_id: string
          posted_variance: number | null
          snapshot_qty: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          count_id: string
          counted_at?: string | null
          counted_by?: string | null
          counted_qty?: number | null
          id?: string
          location_id: string
          lot_id?: string | null
          lot_key?: never
          org_id: string
          posted_variance?: number | null
          snapshot_qty?: number
          variant_id: string
        }
        Update: {
          count_id?: string
          counted_at?: string | null
          counted_by?: string | null
          counted_qty?: number | null
          id?: string
          location_id?: string
          lot_id?: string | null
          lot_key?: never
          org_id?: string
          posted_variance?: number | null
          snapshot_qty?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_count_lines_count_id_fkey"
            columns: ["count_id"]
            isOneToOne: false
            referencedRelation: "stock_counts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_lines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_count_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_counts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          number: string
          org_id: string
          posted_at: string | null
          posted_by: string | null
          scope: NonNullable<Json>
          status: Database["public"]["Enums"]["count_status"]
          updated_at: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          number: string
          org_id: string
          posted_at?: string | null
          posted_by?: string | null
          scope?: NonNullable<Json>
          status?: Database["public"]["Enums"]["count_status"]
          updated_at?: string
          warehouse_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          number?: string
          org_id?: string
          posted_at?: string | null
          posted_by?: string | null
          scope?: NonNullable<Json>
          status?: Database["public"]["Enums"]["count_status"]
          updated_at?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_counts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_counts_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_document_lines: {
        Row: {
          document_id: string
          id: string
          line_no: number
          location_id: string
          lot_id: string | null
          org_id: string
          qty: number
          serial_nos: string[] | null
          total_cost: number
          unit_cost: number
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          document_id: string
          id?: string
          line_no: number
          location_id: string
          lot_id?: string | null
          org_id: string
          qty: number
          serial_nos?: string[] | null
          total_cost?: number
          unit_cost?: number
          variant_id: string
        }
        Update: {
          document_id?: string
          id?: string
          line_no?: number
          location_id?: string
          lot_id?: string | null
          org_id?: string
          qty?: number
          serial_nos?: string[] | null
          total_cost?: number
          unit_cost?: number
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_document_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "stock_documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_document_lines_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_document_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_document_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_document_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_documents: {
        Row: {
          id: string
          idempotency_key: string | null
          kind: Database["public"]["Enums"]["stock_doc_kind"]
          note: string | null
          number: string
          org_id: string
          posted_at: string
          posted_by: string | null
          reason_code: string | null
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          idempotency_key?: string | null
          kind: Database["public"]["Enums"]["stock_doc_kind"]
          note?: string | null
          number: string
          org_id: string
          posted_at?: string
          posted_by?: string | null
          reason_code?: string | null
          warehouse_id: string
        }
        Update: {
          id?: string
          idempotency_key?: string | null
          kind?: Database["public"]["Enums"]["stock_doc_kind"]
          note?: string | null
          number?: string
          org_id?: string
          posted_at?: string
          posted_by?: string | null
          reason_code?: string | null
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_documents_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_levels: {
        Row: {
          available: number | null
          id: string
          last_movement_at: string | null
          location_id: string
          lot_id: string | null
          lot_key: string | null
          on_hand: number
          org_id: string
          reserved: number
          variant_id: string
          version: number
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          available?: never
          id?: string
          last_movement_at?: string | null
          location_id: string
          lot_id?: string | null
          lot_key?: never
          on_hand?: number
          org_id: string
          reserved?: number
          variant_id: string
          version?: number
          warehouse_id: string
        }
        Update: {
          available?: never
          id?: string
          last_movement_at?: string | null
          location_id?: string
          lot_id?: string | null
          lot_key?: never
          on_hand?: number
          org_id?: string
          reserved?: number
          variant_id?: string
          version?: number
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_levels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          currency: string
          id: string
          idempotency_key: string | null
          location_id: string
          lot_id: string | null
          movement_type: Database["public"]["Enums"]["movement_type"]
          note: string | null
          org_id: string
          performed_at: string
          performed_by: string | null
          qty: number
          reason_code: string | null
          reverses_movement_id: string | null
          serial_id: string | null
          source_doc_id: string | null
          source_doc_type: string | null
          source_line_id: string | null
          total_cost: number
          unit_cost: number
          variant_id: string
          warehouse_id: string
        }
        ComputedFields: never
        Insert: {
          currency: string
          id?: string
          idempotency_key?: string | null
          location_id: string
          lot_id?: string | null
          movement_type: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          org_id: string
          performed_at?: string
          performed_by?: string | null
          qty: number
          reason_code?: string | null
          reverses_movement_id?: string | null
          serial_id?: string | null
          source_doc_id?: string | null
          source_doc_type?: string | null
          source_line_id?: string | null
          total_cost?: number
          unit_cost?: number
          variant_id: string
          warehouse_id: string
        }
        Update: {
          currency?: string
          id?: string
          idempotency_key?: string | null
          location_id?: string
          lot_id?: string | null
          movement_type?: Database["public"]["Enums"]["movement_type"]
          note?: string | null
          org_id?: string
          performed_at?: string
          performed_by?: string | null
          qty?: number
          reason_code?: string | null
          reverses_movement_id?: string | null
          serial_id?: string | null
          source_doc_id?: string | null
          source_doc_type?: string | null
          source_line_id?: string | null
          total_cost?: number
          unit_cost?: number
          variant_id?: string
          warehouse_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_movement_id_fkey"
            columns: ["reverses_movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_movement_id_fkey"
            columns: ["reverses_movement_id"]
            isOneToOne: false
            referencedRelation: "v_stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_serial_id_fkey"
            columns: ["serial_id"]
            isOneToOne: false
            referencedRelation: "serials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfer_lines: {
        Row: {
          from_location_id: string
          id: string
          line_no: number
          lot_id: string | null
          org_id: string
          qty: number
          serial_nos: string[] | null
          to_location_id: string
          transfer_id: string
          unit_cost: number | null
          variant_id: string
        }
        ComputedFields: never
        Insert: {
          from_location_id: string
          id?: string
          line_no: number
          lot_id?: string | null
          org_id: string
          qty: number
          serial_nos?: string[] | null
          to_location_id: string
          transfer_id: string
          unit_cost?: number | null
          variant_id: string
        }
        Update: {
          from_location_id?: string
          id?: string
          line_no?: number
          lot_id?: string | null
          org_id?: string
          qty?: number
          serial_nos?: string[] | null
          to_location_id?: string
          transfer_id?: string
          unit_cost?: number | null
          variant_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfer_lines_from_location_id_fkey"
            columns: ["from_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_to_location_id_fkey"
            columns: ["to_location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_transfer_id_fkey"
            columns: ["transfer_id"]
            isOneToOne: false
            referencedRelation: "stock_transfers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfer_lines_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_transfers: {
        Row: {
          created_at: string
          created_by: string | null
          dispatched_at: string | null
          from_warehouse_id: string
          id: string
          idempotency_key: string | null
          note: string | null
          number: string
          org_id: string
          received_at: string | null
          status: Database["public"]["Enums"]["transfer_status"]
          to_warehouse_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          from_warehouse_id: string
          id?: string
          idempotency_key?: string | null
          note?: string | null
          number: string
          org_id: string
          received_at?: string | null
          status?: Database["public"]["Enums"]["transfer_status"]
          to_warehouse_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          dispatched_at?: string | null
          from_warehouse_id?: string
          id?: string
          idempotency_key?: string | null
          note?: string | null
          number?: string
          org_id?: string
          received_at?: string | null
          status?: Database["public"]["Enums"]["transfer_status"]
          to_warehouse_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_transfers_from_warehouse_id_fkey"
            columns: ["from_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_transfers_to_warehouse_id_fkey"
            columns: ["to_warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      tax_rates: {
        Row: {
          archived_at: string | null
          created_at: string
          id: string
          is_default: boolean
          name: string
          org_id: string
          rate: number
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          org_id: string
          rate: number
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          org_id?: string
          rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "tax_rates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      uom_conversions: {
        Row: {
          created_at: string
          factor: number
          from_uom_id: string
          id: string
          org_id: string
          to_uom_id: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          factor: number
          from_uom_id: string
          id?: string
          org_id: string
          to_uom_id: string
          variant_id?: string | null
        }
        Update: {
          created_at?: string
          factor?: number
          from_uom_id?: string
          id?: string
          org_id?: string
          to_uom_id?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "uom_conversions_from_uom_id_fkey"
            columns: ["from_uom_id"]
            isOneToOne: false
            referencedRelation: "uoms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uom_conversions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uom_conversions_to_uom_id_fkey"
            columns: ["to_uom_id"]
            isOneToOne: false
            referencedRelation: "uoms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "uom_conversions_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
        ]
      }
      uoms: {
        Row: {
          archived_at: string | null
          code: string
          created_at: string
          decimals: number
          id: string
          kind: Database["public"]["Enums"]["uom_kind"]
          name: string
          org_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code: string
          created_at?: string
          decimals?: number
          id?: string
          kind?: Database["public"]["Enums"]["uom_kind"]
          name: string
          org_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          code?: string
          created_at?: string
          decimals?: number
          id?: string
          kind?: Database["public"]["Enums"]["uom_kind"]
          name?: string
          org_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "uoms_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      warehouses: {
        Row: {
          address: NonNullable<Json>
          archived_at: string | null
          branch_id: string
          code: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          org_id: string
          type: Database["public"]["Enums"]["warehouse_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: NonNullable<Json>
          archived_at?: string | null
          branch_id: string
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          org_id: string
          type?: Database["public"]["Enums"]["warehouse_type"]
          updated_at?: string
        }
        Update: {
          address?: NonNullable<Json>
          archived_at?: string | null
          branch_id?: string
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          org_id?: string
          type?: Database["public"]["Enums"]["warehouse_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "warehouses_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "warehouses_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_categories: {
        Row: {
          archived_at: string | null
          depth: number | null
          id: string | null
          name: string | null
          org_id: string | null
          parent_id: string | null
          path: string | null
          sort: number | null
          sort_path: string[] | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_locations: {
        Row: {
          archived_at: string | null
          code: string | null
          depth: number | null
          id: string | null
          is_default: boolean | null
          is_pickable: boolean | null
          name: string | null
          org_id: string | null
          parent_id: string | null
          path: string | null
          type: Database["public"]["Enums"]["location_type"] | null
          warehouse_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_partner_balances: {
        Row: {
          org_id: string | null
          overdue_receivable: number | null
          partner_id: string | null
          payable: number | null
          receivable: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "invoices_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "partners"
            referencedColumns: ["id"]
          },
        ]
      }
      v_sales_lines: {
        Row: {
          at: string | null
          cost: number | null
          doc_id: string | null
          doc_number: string | null
          org_id: string | null
          partner_id: string | null
          qty: number | null
          revenue: number | null
          source: string | null
          variant_id: string | null
          warehouse_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_stock_by_variant: {
        Row: {
          available: number | null
          avg_cost: number | null
          category_id: string | null
          is_low: boolean | null
          last_movement_at: string | null
          on_hand: number | null
          option_values: Json | null
          org_id: string | null
          product_id: string | null
          product_name: string | null
          reorder_point: number | null
          reserved: number | null
          sku: string | null
          stock_value: number | null
          uom_code: string | null
          variant_id: string | null
          variant_name: string | null
          warehouse_code: string | null
          warehouse_id: string | null
          warehouse_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      v_stock_movements: {
        Row: {
          currency: string | null
          id: string | null
          idempotency_key: string | null
          is_reversed: boolean | null
          location_code: string | null
          location_id: string | null
          lot_id: string | null
          lot_no: string | null
          movement_type: Database["public"]["Enums"]["movement_type"] | null
          note: string | null
          option_values: Json | null
          org_id: string | null
          performed_at: string | null
          performed_by: string | null
          performed_by_name: string | null
          product_name: string | null
          qty: number | null
          reason_code: string | null
          reverses_movement_id: string | null
          serial_id: string | null
          serial_no: string | null
          sku: string | null
          source_doc_id: string | null
          source_doc_type: string | null
          source_line_id: string | null
          source_number: string | null
          total_cost: number | null
          unit_cost: number | null
          variant_id: string | null
          variant_name: string | null
          warehouse_code: string | null
          warehouse_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "stock_movements_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_movement_id_fkey"
            columns: ["reverses_movement_id"]
            isOneToOne: false
            referencedRelation: "stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_reverses_movement_id_fkey"
            columns: ["reverses_movement_id"]
            isOneToOne: false
            referencedRelation: "v_stock_movements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_serial_id_fkey"
            columns: ["serial_id"]
            isOneToOne: false
            referencedRelation: "serials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
      v_stock_on_hand: {
        Row: {
          available: number | null
          avg_cost: number | null
          category_id: string | null
          expiry_date: string | null
          id: string | null
          last_movement_at: string | null
          location_code: string | null
          location_id: string | null
          lot_id: string | null
          lot_no: string | null
          on_hand: number | null
          option_values: Json | null
          org_id: string | null
          product_id: string | null
          product_name: string | null
          reorder_point: number | null
          reserved: number | null
          sku: string | null
          stock_value: number | null
          tracking: Database["public"]["Enums"]["tracking_type"] | null
          uom_code: string | null
          variant_id: string | null
          variant_name: string | null
          warehouse_code: string | null
          warehouse_id: string | null
          warehouse_name: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_lot_id_fkey"
            columns: ["lot_id"]
            isOneToOne: false
            referencedRelation: "lots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_variant_id_fkey"
            columns: ["variant_id"]
            isOneToOne: false
            referencedRelation: "product_variants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_levels_warehouse_id_fkey"
            columns: ["warehouse_id"]
            isOneToOne: false
            referencedRelation: "warehouses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      create_organization: {
        Args: {
          p_currency?: string
          p_industry?: Database["public"]["Enums"]["industry_preset"]
          p_name: string
          p_slug: string
        }
        Returns: {
          archived_at: string | null
          base_currency: string
          created_at: string
          created_by: string | null
          id: string
          industry_preset: Database["public"]["Enums"]["industry_preset"]
          locale: string
          name: string
          settings: NonNullable<Json>
          slug: string
          timezone: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "organizations"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      import_opening_stock: {
        Args: { p_dry_run?: boolean; p_org: string; p_rows: Json }
        Returns: Json
      }
      import_partners: {
        Args: { p_dry_run?: boolean; p_org: string; p_rows: Json }
        Returns: Json
      }
      import_products: {
        Args: { p_dry_run?: boolean; p_org: string; p_rows: Json }
        Returns: Json
      }
      invoice_from_order: {
        Args: {
          p_order_id: string
          p_type: Database["public"]["Enums"]["invoice_type"]
        }
        Returns: string
      }
      invoice_save: { Args: { p: Json }; Returns: string }
      invoice_set_status: {
        Args: { p_action: string; p_invoice_id: string }
        Returns: undefined
      }
      lookup_variants: {
        Args: { p_limit?: number; p_org_id: string; p_query: string }
        Returns: {
          exact: boolean
          matched_barcode: string
          product_id: string
          product_name: string
          sku: string
          variant_id: string
          variant_name: string
        }[]
      }
      next_document_number: {
        Args: { p_doc_type: string; p_org_id: string }
        Returns: string
      }
      org_update_settings: {
        Args: { p: Json; p_org: string }
        Returns: undefined
      }
      payment_record: { Args: { p: Json }; Returns: string }
      po_receive: { Args: { p: Json }; Returns: string }
      po_save: { Args: { p: Json }; Returns: string }
      po_set_status: {
        Args: { p_action: string; p_po_id: string }
        Returns: undefined
      }
      report_dead_stock: {
        Args: { p_days?: number; p_org: string }
        Returns: {
          idle_days: number
          last_in_at: string
          last_out_at: string
          on_hand: number
          product_name: string
          sku: string
          stock_value: number
          uom_code: string
          variant_id: string
          variant_name: string
          warehouse_code: string
          warehouse_id: string
        }[]
      }
      report_kpis: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: Json
      }
      report_margin: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: {
          cost: number
          margin: number
          margin_pct: number
          product_name: string
          qty: number
          revenue: number
          sku: string
          variant_id: string
          variant_name: string
        }[]
      }
      report_sales_series: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: {
          cost: number
          day: string
          revenue: number
        }[]
      }
      report_turnover: {
        Args: { p_from: string; p_org: string; p_to: string }
        Returns: {
          cogs: number
          days_of_cover: number
          on_hand: number
          out_qty: number
          product_name: string
          sku: string
          stock_value: number
          turnover: number
          uom_code: string
          variant_id: string
          variant_name: string
        }[]
      }
      report_valuation: {
        Args: { p_org: string }
        Returns: {
          category_id: string
          category_name: string
          items: number
          qty: number
          value: number
          warehouse_code: string
          warehouse_id: string
          warehouse_name: string
        }[]
      }
      return_post: { Args: { p: Json }; Returns: string }
      save_product: { Args: { p: Json }; Returns: string }
      so_confirm: { Args: { p_so_id: string }; Returns: undefined }
      so_reserve: { Args: { p_so_id: string }; Returns: undefined }
      so_save: { Args: { p: Json }; Returns: string }
      so_set_status: {
        Args: { p_action: string; p_so_id: string }
        Returns: undefined
      }
      so_ship: { Args: { p: Json }; Returns: string }
      stock_count_add_line: {
        Args: { p_count_id: string; p_line: Json }
        Returns: string
      }
      stock_count_cancel: { Args: { p_count_id: string }; Returns: undefined }
      stock_count_create: { Args: { p: Json }; Returns: string }
      stock_count_post: { Args: { p_count_id: string }; Returns: undefined }
      stock_post_document: { Args: { p: Json }; Returns: string }
      stock_reverse_movement: {
        Args: { p_movement_id: string; p_reason?: string }
        Returns: string
      }
      stock_transfer_cancel: {
        Args: { p_transfer_id: string }
        Returns: undefined
      }
      stock_transfer_create: { Args: { p: Json }; Returns: string }
      stock_transfer_dispatch: {
        Args: { p_transfer_id: string }
        Returns: undefined
      }
      stock_transfer_receive: {
        Args: { p_transfer_id: string }
        Returns: undefined
      }
    }
    Enums: {
      barcode_symbology: "ean13" | "ean8" | "upca" | "code128" | "qr" | "other"
      count_status: "counting" | "posted" | "cancelled"
      custom_field_entity: "product" | "variant" | "partner" | "warehouse"
      custom_field_type:
        | "text"
        | "number"
        | "date"
        | "bool"
        | "select"
        | "multiselect"
      industry_preset:
        | "general"
        | "retail"
        | "wholesale"
        | "ecommerce"
        | "manufacturing"
        | "warehouse_3pl"
        | "service_parts"
        | "food_pharma"
      invoice_status: "draft" | "issued" | "partially_paid" | "paid" | "void"
      invoice_type: "sales" | "purchase"
      location_type: "zone" | "aisle" | "rack" | "shelf" | "bin"
      membership_status: "active" | "suspended"
      movement_type:
        | "opening"
        | "receipt"
        | "issue"
        | "transfer_out"
        | "transfer_in"
        | "adjustment"
        | "count"
        | "return_in"
        | "return_out"
        | "production_consume"
        | "production_output"
        | "reversal"
      org_role: "owner" | "admin" | "manager" | "warehouse" | "sales" | "viewer"
      partner_kind: "company" | "person"
      payment_method: "cash" | "bank" | "card" | "other"
      po_status:
        | "draft"
        | "ordered"
        | "partial"
        | "received"
        | "closed"
        | "cancelled"
      product_type: "stocked" | "consumable" | "service" | "kit"
      return_direction: "customer" | "supplier"
      return_disposition: "restock" | "scrap"
      serial_status:
        | "in_stock"
        | "in_transit"
        | "shipped"
        | "scrapped"
        | "returned"
      so_status:
        | "draft"
        | "confirmed"
        | "partial"
        | "shipped"
        | "closed"
        | "cancelled"
      stock_doc_kind: "receipt" | "issue" | "adjustment" | "opening"
      tracking_type: "none" | "lot" | "serial"
      transfer_status: "draft" | "in_transit" | "received" | "cancelled"
      uom_kind: "count" | "weight" | "volume" | "length" | "area" | "time"
      warehouse_type: "main" | "store" | "transit" | "virtual" | "third_party"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      barcode_symbology: ["ean13", "ean8", "upca", "code128", "qr", "other"],
      count_status: ["counting", "posted", "cancelled"],
      custom_field_entity: ["product", "variant", "partner", "warehouse"],
      custom_field_type: [
        "text",
        "number",
        "date",
        "bool",
        "select",
        "multiselect",
      ],
      industry_preset: [
        "general",
        "retail",
        "wholesale",
        "ecommerce",
        "manufacturing",
        "warehouse_3pl",
        "service_parts",
        "food_pharma",
      ],
      invoice_status: ["draft", "issued", "partially_paid", "paid", "void"],
      invoice_type: ["sales", "purchase"],
      location_type: ["zone", "aisle", "rack", "shelf", "bin"],
      membership_status: ["active", "suspended"],
      movement_type: [
        "opening",
        "receipt",
        "issue",
        "transfer_out",
        "transfer_in",
        "adjustment",
        "count",
        "return_in",
        "return_out",
        "production_consume",
        "production_output",
        "reversal",
      ],
      org_role: ["owner", "admin", "manager", "warehouse", "sales", "viewer"],
      partner_kind: ["company", "person"],
      payment_method: ["cash", "bank", "card", "other"],
      po_status: [
        "draft",
        "ordered",
        "partial",
        "received",
        "closed",
        "cancelled",
      ],
      product_type: ["stocked", "consumable", "service", "kit"],
      return_direction: ["customer", "supplier"],
      return_disposition: ["restock", "scrap"],
      serial_status: [
        "in_stock",
        "in_transit",
        "shipped",
        "scrapped",
        "returned",
      ],
      so_status: [
        "draft",
        "confirmed",
        "partial",
        "shipped",
        "closed",
        "cancelled",
      ],
      stock_doc_kind: ["receipt", "issue", "adjustment", "opening"],
      tracking_type: ["none", "lot", "serial"],
      transfer_status: ["draft", "in_transit", "received", "cancelled"],
      uom_kind: ["count", "weight", "volume", "length", "area", "time"],
      warehouse_type: ["main", "store", "transit", "virtual", "third_party"],
    },
  },
} as const
