
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_name": string,"created_at": string,"details": NonNullable<Json>,"entity_id": string,"entity_type": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_name": string,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id": string,"entity_type": string,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_name"?: string,"created_at"?: string,"details"?: NonNullable<Json>,"entity_id"?: string,"entity_type"?: string,"id"?: never
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"app_errors": {
                  Row: {
                    "at": string,"id": number,"message": string,"path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: never,"message": string,"path": string
                  }
                  Update: {
                    "at"?: string,"id"?: never,"message"?: string,"path"?: string
                  }
                  Relationships: [
                    
                  ]
                },"attendance": {
                  Row: {
                    "clock_in": string,"clock_out": string | null,"edited_by": string | null,"id": string,"staff_id": string,"staff_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clock_in"?: string,"clock_out"?: string | null,"edited_by"?: string | null,"id"?: string,"staff_id": string,"staff_name": string
                  }
                  Update: {
                    "clock_in"?: string,"clock_out"?: string | null,"edited_by"?: string | null,"id"?: string,"staff_id"?: string,"staff_name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_edited_by_fkey"
      columns: ["edited_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"campaign_sends": {
                  Row: {
                    "campaign_id": string,"customer_id": string,"sent_at": string,"sent_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"customer_id": string,"sent_at"?: string,"sent_by"?: string | null
                  }
                  Update: {
                    "campaign_id"?: string,"customer_id"?: string,"sent_at"?: string,"sent_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaign_sends_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "campaigns"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_sends_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "campaign_sends_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"campaigns": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"message": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"message": string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"message"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "campaigns_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_closings": {
                  Row: {
                    "closed_at": string,"closed_by": string | null,"closed_by_name": string | null,"counted_cash_paise": number,"day": string,"expected_cash_paise": number,"note": string,"upi_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string,"closed_by"?: string | null,"closed_by_name"?: string | null,"counted_cash_paise": number,"day": string,"expected_cash_paise": number,"note"?: string,"upi_paise": number
                  }
                  Update: {
                    "closed_at"?: string,"closed_by"?: string | null,"closed_by_name"?: string | null,"counted_cash_paise"?: number,"day"?: string,"expected_cash_paise"?: number,"note"?: string,"upi_paise"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_closings_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"ends_on": string | null,"id": string,"is_active": boolean,"kind": string,"max_off_paise": number | null,"max_uses": number | null,"min_order_paise": number,"once_per_phone": boolean,"starts_on": string | null,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"is_active"?: boolean,"kind": string,"max_off_paise"?: number | null,"max_uses"?: number | null,"min_order_paise"?: number,"once_per_phone"?: boolean,"starts_on"?: string | null,"updated_at"?: string,"value": number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: string,"max_off_paise"?: number | null,"max_uses"?: number | null,"min_order_paise"?: number,"once_per_phone"?: boolean,"starts_on"?: string | null,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"customers": {
                  Row: {
                    "allergies": string,"created_at": string,"id": string,"marketing_ok": boolean,"name": string | null,"notes": string,"phone": string,"stopped_at": string | null,"unsubscribe_token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allergies"?: string,"created_at"?: string,"id"?: string,"marketing_ok"?: boolean,"name"?: string | null,"notes"?: string,"phone": string,"stopped_at"?: string | null,"unsubscribe_token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "allergies"?: string,"created_at"?: string,"id"?: string,"marketing_ok"?: boolean,"name"?: string | null,"notes"?: string,"phone"?: string,"stopped_at"?: string | null,"unsubscribe_token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"data_changes": {
                  Row: {
                    "action": string,"actor_name": string,"at": string,"change": string,"id": number,"new_row": Json | null,"old_row": NonNullable<Json>,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_name": string,"at"?: string,"change": string,"id"?: never,"new_row"?: Json | null,"old_row": NonNullable<Json>,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor_name"?: string,"at"?: string,"change"?: string,"id"?: never,"new_row"?: Json | null,"old_row"?: NonNullable<Json>,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"deliveries": {
                  Row: {
                    "address": string,"assigned_at": string | null,"assigned_by": string | null,"distance_m": number | null,"lat": number | null,"lng": number | null,"order_id": string,"pincode": string | null,"rider_id": string | null,"rider_name": string | null,"rider_phone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"assigned_at"?: string | null,"assigned_by"?: string | null,"distance_m"?: number | null,"lat"?: number | null,"lng"?: number | null,"order_id": string,"pincode"?: string | null,"rider_id"?: string | null,"rider_name"?: string | null,"rider_phone"?: string | null
                  }
                  Update: {
                    "address"?: string,"assigned_at"?: string | null,"assigned_by"?: string | null,"distance_m"?: number | null,"lat"?: number | null,"lng"?: number | null,"order_id"?: string,"pincode"?: string | null,"rider_id"?: string | null,"rider_name"?: string | null,"rider_phone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "deliveries_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deliveries_rider_id_fkey"
      columns: ["rider_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"expenses": {
                  Row: {
                    "amount_paise": number,"category": string,"created_at": string,"created_by": string | null,"id": string,"idempotency_key": string,"note": string,"spent_on": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"category": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"idempotency_key": string,"note"?: string,"spent_on": string
                  }
                  Update: {
                    "amount_paise"?: number,"category"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"idempotency_key"?: string,"note"?: string,"spent_on"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "expenses_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"feast_items": {
                  Row: {
                    "feast_id": string,"item_id": string,"quantity": number,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "feast_id": string,"item_id": string,"quantity"?: number,"sort_order"?: number
                  }
                  Update: {
                    "feast_id"?: string,"item_id"?: string,"quantity"?: number,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "feast_items_feast_id_fkey"
      columns: ["feast_id"]
isOneToOne: false
      referencedRelation: "feasts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feast_items_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    }
                  ]
                },"feasts": {
                  Row: {
                    "created_at": string,"id": string,"includes": (string)[],"is_active": boolean,"is_sold_out": boolean,"name": string,"photo_path": string | null,"price_paise": number,"serves": string,"slug": string,"sort_order": number,"tag": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"includes"?: (string)[],"is_active"?: boolean,"is_sold_out"?: boolean,"name": string,"photo_path"?: string | null,"price_paise": number,"serves"?: string,"slug": string,"sort_order"?: number,"tag"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"includes"?: (string)[],"is_active"?: boolean,"is_sold_out"?: boolean,"name"?: string,"photo_path"?: string | null,"price_paise"?: number,"serves"?: string,"slug"?: string,"sort_order"?: number,"tag"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feedback": {
                  Row: {
                    "comment": string,"created_at": string,"id": string,"order_id": string,"rating": number
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string,"created_at"?: string,"id"?: string,"order_id": string,"rating": number
                  }
                  Update: {
                    "comment"?: string,"created_at"?: string,"id"?: string,"order_id"?: string,"rating"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "feedback_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"ingredients": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"low_stock": number,"name": string,"unit": Database["public"]['Enums']["ingredient_unit"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"low_stock"?: number,"name": string,"unit": Database["public"]['Enums']["ingredient_unit"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"low_stock"?: number,"name"?: string,"unit"?: Database["public"]['Enums']["ingredient_unit"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"invoice_counters": {
                  Row: {
                    "fy": string,"last_no": number
                  }
                  ComputedFields: never
                  Insert: {
                    "fy": string,"last_no": number
                  }
                  Update: {
                    "fy"?: string,"last_no"?: number
                  }
                  Relationships: [
                    
                  ]
                },"invoices": {
                  Row: {
                    "cancel_reason": string | null,"cancelled_at": string | null,"data": NonNullable<Json>,"fy": string,"id": string,"issued_at": string,"number": string,"order_id": string | null,"seq": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"data": NonNullable<Json>,"fy": string,"id"?: string,"issued_at"?: string,"number": string,"order_id"?: string | null,"seq": number
                  }
                  Update: {
                    "cancel_reason"?: string | null,"cancelled_at"?: string | null,"data"?: NonNullable<Json>,"fy"?: string,"id"?: string,"issued_at"?: string,"number"?: string,"order_id"?: string | null,"seq"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"item_options": {
                  Row: {
                    "created_at": string,"id": string,"is_available": boolean,"item_id": string,"kind": string,"name": string,"price_paise": number,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_available"?: boolean,"item_id": string,"kind": string,"name": string,"price_paise": number,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_available"?: boolean,"item_id"?: string,"kind"?: string,"name"?: string,"price_paise"?: number,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "item_options_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    }
                  ]
                },"kot_prints": {
                  Row: {
                    "claimed_at": string | null,"order_id": string,"printed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"order_id": string,"printed_at"?: string | null
                  }
                  Update: {
                    "claimed_at"?: string | null,"order_id"?: string,"printed_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "kot_prints_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"loyalty_transactions": {
                  Row: {
                    "created_at": string,"customer_id": string,"id": number,"kind": string,"order_id": string | null,"points": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"id"?: never,"kind": string,"order_id"?: string | null,"points": number
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"id"?: never,"kind"?: string,"order_id"?: string | null,"points"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "loyalty_transactions_customer_id_fkey"
      columns: ["customer_id"]
isOneToOne: false
      referencedRelation: "customers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "loyalty_transactions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"menu_items": {
                  Row: {
                    "art": Json | null,"category_id": string,"created_at": string,"description": string,"diet": string,"id": string,"is_active": boolean,"is_sold_out": boolean,"name": string,"photo_path": string | null,"price_paise": number,"slug": string,"sold_out_by_stock": boolean,"sort_order": number,"tag": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "art"?: Json | null,"category_id": string,"created_at"?: string,"description"?: string,"diet": string,"id"?: string,"is_active"?: boolean,"is_sold_out"?: boolean,"name": string,"photo_path"?: string | null,"price_paise": number,"slug": string,"sold_out_by_stock"?: boolean,"sort_order"?: number,"tag"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "art"?: Json | null,"category_id"?: string,"created_at"?: string,"description"?: string,"diet"?: string,"id"?: string,"is_active"?: boolean,"is_sold_out"?: boolean,"name"?: string,"photo_path"?: string | null,"price_paise"?: number,"slug"?: string,"sold_out_by_stock"?: boolean,"sort_order"?: number,"tag"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "menu_items_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "attempts": number,"body": string,"channel": string,"created_at": string,"error": string | null,"event": string,"id": number,"locked_at": string | null,"order_id": string | null,"recipient": string,"reservation_id": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["notify_status"],"test_mode": boolean | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body": string,"channel": string,"created_at"?: string,"error"?: string | null,"event": string,"id"?: never,"locked_at"?: string | null,"order_id"?: string | null,"recipient": string,"reservation_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notify_status"],"test_mode"?: boolean | null
                  }
                  Update: {
                    "attempts"?: number,"body"?: string,"channel"?: string,"created_at"?: string,"error"?: string | null,"event"?: string,"id"?: never,"locked_at"?: string | null,"order_id"?: string | null,"recipient"?: string,"reservation_id"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["notify_status"],"test_mode"?: boolean | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: false
      referencedRelation: "reservations"
      referencedColumns: ["id"]
    }
                  ]
                },"offers": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"is_active": boolean,"sort_order": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"sort_order"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"is_active"?: boolean,"sort_order"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "contents": (string)[],"dish_id": string | null,"feast_id": string | null,"id": string,"line_paise": number,"name": string,"options": (string)[],"order_id": string,"quantity": number,"sort_order": number,"unit_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                    "contents"?: (string)[],"dish_id"?: string | null,"feast_id"?: string | null,"id"?: string,"line_paise": number,"name": string,"options"?: (string)[],"order_id": string,"quantity": number,"sort_order"?: number,"unit_paise": number
                  }
                  Update: {
                    "contents"?: (string)[],"dish_id"?: string | null,"feast_id"?: string | null,"id"?: string,"line_paise"?: number,"name"?: string,"options"?: (string)[],"order_id"?: string,"quantity"?: number,"sort_order"?: number,"unit_paise"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_dish_id_fkey"
      columns: ["dish_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_feast_id_fkey"
      columns: ["feast_id"]
isOneToOne: false
      referencedRelation: "feasts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"order_pings": {
                  Row: {
                    "created_at": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never
                  }
                  Update: {
                    "created_at"?: string,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"order_status_history": {
                  Row: {
                    "created_at": string,"from_status": Database["public"]['Enums']["order_status"] | null,"id": number,"order_id": string,"reason": string | null,"staff_id": string | null,"staff_name": string | null,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"order_id": string,"reason"?: string | null,"staff_id"?: string | null,"staff_name"?: string | null,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: never,"order_id"?: string,"reason"?: string | null,"staff_id"?: string | null,"staff_name"?: string | null,"to_status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_status_history_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "app": string | null,"app_payout": Json | null,"app_ref": string | null,"cook_minutes": number,"cooking_started_at": string | null,"coupon_code": string | null,"coupon_paise": number,"created_at": string,"created_by": string | null,"customer_name": string | null,"customer_phone": string | null,"delivery_paise": number,"discount_paise": number,"gst_included": boolean,"gst_paise": number,"gst_rate_percent": number,"id": string,"idempotency_key": string,"marketing_ok": boolean,"no_kot": boolean,"note": string,"order_no": number,"paid_at": string | null,"paid_by": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"payment_status": Database["public"]['Enums']["payment_status"],"points_paise": number,"points_used": number,"proof_path": string | null,"reason": string | null,"source": string,"status": Database["public"]['Enums']["order_status"],"stock_used": boolean,"subtotal_paise": number,"table_id": string | null,"table_name": string | null,"total_paise": number,"tracking_token": string,"type": Database["public"]['Enums']["order_type"],"updated_at": string,"utr": string | null,"utr_at": string | null,"via_whatsapp": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "app"?: string | null,"app_payout"?: Json | null,"app_ref"?: string | null,"cook_minutes"?: number,"cooking_started_at"?: string | null,"coupon_code"?: string | null,"coupon_paise"?: number,"created_at"?: string,"created_by"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"delivery_paise"?: number,"discount_paise"?: number,"gst_included": boolean,"gst_paise": number,"gst_rate_percent": number,"id"?: string,"idempotency_key": string,"marketing_ok"?: boolean,"no_kot"?: boolean,"note"?: string,"order_no"?: never,"paid_at"?: string | null,"paid_by"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"points_paise"?: number,"points_used"?: number,"proof_path"?: string | null,"reason"?: string | null,"source": string,"status": Database["public"]['Enums']["order_status"],"stock_used"?: boolean,"subtotal_paise": number,"table_id"?: string | null,"table_name"?: string | null,"total_paise": number,"tracking_token"?: string,"type": Database["public"]['Enums']["order_type"],"updated_at"?: string,"utr"?: string | null,"utr_at"?: string | null,"via_whatsapp"?: boolean
                  }
                  Update: {
                    "app"?: string | null,"app_payout"?: Json | null,"app_ref"?: string | null,"cook_minutes"?: number,"cooking_started_at"?: string | null,"coupon_code"?: string | null,"coupon_paise"?: number,"created_at"?: string,"created_by"?: string | null,"customer_name"?: string | null,"customer_phone"?: string | null,"delivery_paise"?: number,"discount_paise"?: number,"gst_included"?: boolean,"gst_paise"?: number,"gst_rate_percent"?: number,"id"?: string,"idempotency_key"?: string,"marketing_ok"?: boolean,"no_kot"?: boolean,"note"?: string,"order_no"?: never,"paid_at"?: string | null,"paid_by"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"payment_status"?: Database["public"]['Enums']["payment_status"],"points_paise"?: number,"points_used"?: number,"proof_path"?: string | null,"reason"?: string | null,"source"?: string,"status"?: Database["public"]['Enums']["order_status"],"stock_used"?: boolean,"subtotal_paise"?: number,"table_id"?: string | null,"table_name"?: string | null,"total_paise"?: number,"tracking_token"?: string,"type"?: Database["public"]['Enums']["order_type"],"updated_at"?: string,"utr"?: string | null,"utr_at"?: string | null,"via_whatsapp"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "orders_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "restaurant_tables"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"id": string,"method": Database["public"]['Enums']["pay_method"],"order_id": string,"received_at": string,"received_by": string | null,"utr": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"id"?: string,"method": Database["public"]['Enums']["pay_method"],"order_id": string,"received_at"?: string,"received_by"?: string | null,"utr"?: string | null
                  }
                  Update: {
                    "amount_paise"?: number,"id"?: string,"method"?: Database["public"]['Enums']["pay_method"],"order_id"?: string,"received_at"?: string,"received_by"?: string | null,"utr"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"phone_codes": {
                  Row: {
                    "attempts": number,"code_hash": string,"expires_at": string,"phone": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"expires_at": string,"phone": string,"verified_at"?: string | null
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"expires_at"?: string,"phone"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"purchase_items": {
                  Row: {
                    "cost_paise": number,"id": string,"ingredient_id": string,"purchase_id": string,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_paise": number,"id"?: string,"ingredient_id": string,"purchase_id": string,"quantity": number
                  }
                  Update: {
                    "cost_paise"?: number,"id"?: string,"ingredient_id"?: string,"purchase_id"?: string,"quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchase_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredient_stock"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_items_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchase_items_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "purchases"
      referencedColumns: ["id"]
    }
                  ]
                },"purchases": {
                  Row: {
                    "bought_on": string,"created_at": string,"created_by": string | null,"id": string,"idempotency_key": string,"note": string,"supplier_id": string | null,"total_paise": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bought_on": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"idempotency_key": string,"note"?: string,"supplier_id"?: string | null,"total_paise": number
                  }
                  Update: {
                    "bought_on"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"idempotency_key"?: string,"note"?: string,"supplier_id"?: string | null,"total_paise"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "purchases_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "purchases_supplier_id_fkey"
      columns: ["supplier_id"]
isOneToOne: false
      referencedRelation: "suppliers"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"window_started_at"?: string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_started_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recipes": {
                  Row: {
                    "id": string,"ingredient_id": string,"item_id": string,"option_id": string | null,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"ingredient_id": string,"item_id": string,"option_id"?: string | null,"quantity": number
                  }
                  Update: {
                    "id"?: string,"ingredient_id"?: string,"item_id"?: string,"option_id"?: string | null,"quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredient_stock"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_item_id_fkey"
      columns: ["item_id"]
isOneToOne: false
      referencedRelation: "menu_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipes_option_id_fkey"
      columns: ["option_id"]
isOneToOne: false
      referencedRelation: "item_options"
      referencedColumns: ["id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "amount_paise": number,"id": string,"method": Database["public"]['Enums']["pay_method"],"order_id": string,"reason": string,"reference": string,"refunded_at": string,"refunded_by": string | null,"request_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"id"?: string,"method": Database["public"]['Enums']["pay_method"],"order_id": string,"reason": string,"reference"?: string,"refunded_at"?: string,"refunded_by"?: string | null,"request_key": string
                  }
                  Update: {
                    "amount_paise"?: number,"id"?: string,"method"?: Database["public"]['Enums']["pay_method"],"order_id"?: string,"reason"?: string,"reference"?: string,"refunded_at"?: string,"refunded_by"?: string | null,"request_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_refunded_by_fkey"
      columns: ["refunded_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"reservations": {
                  Row: {
                    "booking_no": number,"created_at": string,"created_by": string | null,"customer_name": string,"customer_phone": string,"ends_at": string,"guests": number,"id": string,"idempotency_key": string,"marketing_ok": boolean,"occasion": string,"reason": string | null,"requests": string,"source": string,"starts_at": string,"status": Database["public"]['Enums']["reservation_status"],"table_id": string,"table_name": string,"token": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_no"?: never,"created_at"?: string,"created_by"?: string | null,"customer_name": string,"customer_phone": string,"ends_at": string,"guests": number,"id"?: string,"idempotency_key": string,"marketing_ok"?: boolean,"occasion"?: string,"reason"?: string | null,"requests"?: string,"source": string,"starts_at": string,"status": Database["public"]['Enums']["reservation_status"],"table_id": string,"table_name": string,"token"?: string,"updated_at"?: string
                  }
                  Update: {
                    "booking_no"?: never,"created_at"?: string,"created_by"?: string | null,"customer_name"?: string,"customer_phone"?: string,"ends_at"?: string,"guests"?: number,"id"?: string,"idempotency_key"?: string,"marketing_ok"?: boolean,"occasion"?: string,"reason"?: string | null,"requests"?: string,"source"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["reservation_status"],"table_id"?: string,"table_name"?: string,"token"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reservations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reservations_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "restaurant_tables"
      referencedColumns: ["id"]
    }
                  ]
                },"restaurant_tables": {
                  Row: {
                    "code": string,"created_at": string,"floor_x": number,"floor_y": number,"id": string,"is_active": boolean,"name": string,"seats": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"floor_x"?: number,"floor_y"?: number,"id"?: string,"is_active"?: boolean,"name": string,"seats": number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"floor_x"?: number,"floor_y"?: number,"id"?: string,"is_active"?: boolean,"name"?: string,"seats"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "is_public": boolean,"key": string,"updated_at": string,"updated_by": string | null,"value": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "is_public"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value"?: Json | null
                  }
                  Update: {
                    "is_public"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"staff": {
                  Row: {
                    "created_at": string,"email": string,"full_name": string,"id": string,"is_active": boolean,"phone": string | null,"role": Database["public"]['Enums']["staff_role"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"full_name": string,"id": string,"is_active"?: boolean,"phone"?: string | null,"role": Database["public"]['Enums']["staff_role"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"is_active"?: boolean,"phone"?: string | null,"role"?: Database["public"]['Enums']["staff_role"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stock_counts": {
                  Row: {
                    "counted": number,"counted_by": string | null,"counted_by_name": string | null,"created_at": string,"expected": number,"id": string,"ingredient_id": string,"note": string,"request_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "counted": number,"counted_by"?: string | null,"counted_by_name"?: string | null,"created_at"?: string,"expected": number,"id"?: string,"ingredient_id": string,"note"?: string,"request_key": string
                  }
                  Update: {
                    "counted"?: number,"counted_by"?: string | null,"counted_by_name"?: string | null,"created_at"?: string,"expected"?: number,"id"?: string,"ingredient_id"?: string,"note"?: string,"request_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_counts_counted_by_fkey"
      columns: ["counted_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_counts_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredient_stock"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_counts_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    }
                  ]
                },"stock_movements": {
                  Row: {
                    "created_at": string,"id": number,"ingredient_id": string,"kind": Database["public"]['Enums']["stock_kind"],"note": string,"order_id": string | null,"purchase_id": string | null,"quantity": number,"request_key": string | null,"staff_id": string | null,"staff_name": string | null,"unit_cost": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"ingredient_id": string,"kind": Database["public"]['Enums']["stock_kind"],"note"?: string,"order_id"?: string | null,"purchase_id"?: string | null,"quantity": number,"request_key"?: string | null,"staff_id"?: string | null,"staff_name"?: string | null,"unit_cost"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"ingredient_id"?: string,"kind"?: Database["public"]['Enums']["stock_kind"],"note"?: string,"order_id"?: string | null,"purchase_id"?: string | null,"quantity"?: number,"request_key"?: string | null,"staff_id"?: string | null,"staff_name"?: string | null,"unit_cost"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "stock_movements_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredient_stock"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_purchase_id_fkey"
      columns: ["purchase_id"]
isOneToOne: false
      referencedRelation: "purchases"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "stock_movements_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    }
                  ]
                },"suppliers": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"note": string,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name": string,"note"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"note"?: string,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"table_sessions": {
                  Row: {
                    "billing_at": string | null,"closed_at": string | null,"closed_by": string | null,"guests": number | null,"id": string,"opened_at": string,"opened_by": string | null,"reservation_id": string | null,"table_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_at"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"guests"?: number | null,"id"?: string,"opened_at"?: string,"opened_by"?: string | null,"reservation_id"?: string | null,"table_id": string
                  }
                  Update: {
                    "billing_at"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"guests"?: number | null,"id"?: string,"opened_at"?: string,"opened_by"?: string | null,"reservation_id"?: string | null,"table_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "table_sessions_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "table_sessions_opened_by_fkey"
      columns: ["opened_by"]
isOneToOne: false
      referencedRelation: "staff"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "table_sessions_reservation_id_fkey"
      columns: ["reservation_id"]
isOneToOne: true
      referencedRelation: "reservations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "table_sessions_table_id_fkey"
      columns: ["table_id"]
isOneToOne: false
      referencedRelation: "restaurant_tables"
      referencedColumns: ["id"]
    }
                  ]
                },"utr_numbers": {
                  Row: {
                    "created_at": string,"order_id": string,"utr": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"order_id": string,"utr": string
                  }
                  Update: {
                    "created_at"?: string,"order_id"?: string,"utr"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "utr_numbers_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "ingredient_stock": {
                  Row: {
                    "id": string,"is_active": boolean,"low_stock": number,"name": string,"stock": number,"unit": Database["public"]['Enums']["ingredient_unit"],"unit_cost": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "id"?: string | null,"is_active"?: boolean | null,"low_stock"?: number | null,"name"?: string | null,"stock"?: never,"unit"?: Database["public"]['Enums']["ingredient_unit"] | null,"unit_cost"?: never
                         }
                        Update: {
                           "id"?: string | null,"is_active"?: boolean | null,"low_stock"?: number | null,"name"?: string | null,"stock"?: never,"unit"?: Database["public"]['Enums']["ingredient_unit"] | null,"unit_cost"?: never
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "app_payout":
{ Args: { "p_app": string,"p_value": number }; Returns: Json
                           },
"assign_rider":
{ Args: { "p_name": string,"p_order_id": string,"p_phone": string }; Returns: undefined
                           },
"assign_rider_login":
{ Args: { "p_order_id": string,"p_rider_id"?: string }; Returns: undefined
                           },
"average_cost":
{ Args: { "p_ingredient": string }; Returns: number
                           },
"booking_length":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"business_date":
{ Args: { "p_at": string }; Returns: string
                           },
"business_day_start":
{ Args: { "p_day": string }; Returns: string
                           },
"cancel_order":
{ Args: { "p_order_id": string,"p_reason": string,"p_waste": boolean }; Returns: undefined
                           },
"change_cook_time":
{ Args: { "p_by": number,"p_order_id": string }; Returns: number
                           },
"change_order_status":
{ Args: { "p_order_id": string,"p_reason"?: string,"p_to": Database["public"]['Enums']["order_status"] }; Returns: undefined
                           },
"change_reservation":
{ Args: { "p_id": string,"p_reason"?: string,"p_to": Database["public"]['Enums']["reservation_status"] }; Returns: undefined
                           },
"check_data_target":
{ Args: { "p_key": Json,"p_table": string }; Returns: unknown
                           },
"check_in":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"check_out":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"check_phone_code":
{ Args: { "p_code": string,"p_phone": string }; Returns: boolean
                           },
"claim_kot":
{ Args: { "p_order_id": string }; Returns: boolean
                           },
"claim_notifications":
{ Args: { "p_limit": number }; Returns: {
              "attempts": number,
"body": string,
"channel": string,
"created_at": string,
"error": string | null,
"event": string,
"id": number,
"locked_at": string | null,
"order_id": string | null,
"recipient": string,
"reservation_id": string | null,
"sent_at": string | null,
"status": Database["public"]['Enums']["notify_status"],
"test_mode": boolean | null
            }[]
                          SetofOptions: {
        from: "*"
        to: "notifications"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_utr":
{ Args: { "p_order_id": string,"p_utr": string }; Returns: undefined
                           },
"close_day":
{ Args: { "p_counted": number,"p_day": string,"p_note": string }; Returns: undefined
                           },
"close_table":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"consume_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"coupon_discount":
{ Args: { "p_check_phone": boolean,"p_code": string,"p_phone": string,"p_subtotal": number }; Returns: number
                           },
"current_staff_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["staff_role"]
                           },
"customer_list":
{ Args: { "p_phone"?: string,"p_search"?: string }; Returns: {
              "allergies": string,"bookings": number,"last_seen": string,"name": string,"notes": string,"orders": number,"phone": string,"spend_paise": number
            }[]
                           },
"data_view_only":
{ Args: { "p_table": string }; Returns: boolean
                           },
"day_totals":
{ Args: { "p_day": string }; Returns: Json
                           },
"delivery_riders":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"id": string
            }[]
                           },
"distance_m":
{ Args: { "p_lat1": number,"p_lat2": number,"p_lng1": number,"p_lng2": number }; Returns: number
                           },
"finish_kot":
{ Args: { "p_order_id": string }; Returns: undefined
                           },
"fix_attendance":
{ Args: { "p_id": string,"p_in": string,"p_out": string }; Returns: undefined
                           },
"has_role":
{ Args: { "p_roles": (Database["public"]['Enums']["staff_role"])[] }; Returns: boolean
                           },
"is_counter":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_open":
{ Args: { "p_at": string,"p_hours": Json }; Returns: boolean
                           },
"issue_invoice":
{ Args: { "p_order_id": string }; Returns: string
                           },
"issue_invoice_for":
{ Args: { "p_order_id": string }; Returns: string
                           },
"kitchen_orders":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"kot_ready":
{ Args: { "p_limit"?: number }; Returns: {
              "id": string
            }[]
                           },
"log_order_event":
{ Args: { "p_action": string,"p_details": Json,"p_order_id": string,"p_staff_id": string }; Returns: undefined
                           },
"make_phone_code":
{ Args: { "p_phone": string }; Returns: string
                           },
"mark_billing":
{ Args: { "p_session_id": string }; Returns: undefined
                           },
"mark_order_paid":
{ Args: { "p_order_id": string }; Returns: undefined
                           },
"marketing_audience":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"joined": string,"last_order": string,"name": string,"orders_90": number,"orders_all": number,"phone": string,"spend_paise": number
            }[]
                           },
"open_table":
{ Args: { "p_guests": number,"p_table_id": string }; Returns: undefined
                           },
"order_can_move":
{ Args: { "p_from": Database["public"]['Enums']["order_status"],"p_to": Database["public"]['Enums']["order_status"],"p_type": Database["public"]['Enums']["order_type"] }; Returns: boolean
                           },
"order_ingredients":
{ Args: { "p_order_id": string }; Returns: {
              "ingredient_id": string,"quantity": number
            }[]
                           },
"owner_delete_row":
{ Args: { "p_key": Json,"p_preview"?: boolean,"p_table": string }; Returns: Json
                           },
"owner_query":
{ Args: { "p_sql": string }; Returns: Json
                           },
"owner_rows":
{ Args: { "p_key"?: Json,"p_offset"?: number,"p_search"?: string,"p_table": string }; Returns: Json
                           },
"owner_tables":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"owner_update_row":
{ Args: { "p_key": Json,"p_table": string,"p_values": Json }; Returns: undefined
                           },
"paid_so_far":
{ Args: { "p_order_id": string }; Returns: number
                           },
"place_bill_only":
{ Args: { "p_lines": Json,"p_order": Json,"p_staff_id": string }; Returns: Json
                           },
"place_order":
{ Args: { "p_lines": Json,"p_order": Json,"p_staff_id"?: string }; Returns: Json
                           },
"place_reservation":
{ Args: { "p_booking": Json,"p_staff_id"?: string }; Returns: Json
                           },
"queue_message":
{ Args: { "p_body": string,"p_booking": string,"p_channel": string,"p_event": string,"p_order": string,"p_recipient": string }; Returns: undefined
                           },
"queue_restaurant_alert":
{ Args: { "p_body": string,"p_booking": string,"p_event": string,"p_order": string }; Returns: undefined
                           },
"record_count":
{ Args: { "p_key": string,"p_lines": Json,"p_note": string }; Returns: undefined
                           },
"record_payment":
{ Args: { "p_amount"?: number,"p_method": Database["public"]['Enums']["pay_method"],"p_order_id": string,"p_utr"?: string }; Returns: undefined
                           },
"record_purchase":
{ Args: { "p_purchase": Json }; Returns: string
                           },
"record_refund":
{ Args: { "p_amount": number,"p_key": string,"p_method": Database["public"]['Enums']["pay_method"],"p_order_id": string,"p_reason": string,"p_reference": string }; Returns: undefined
                           },
"record_wastage":
{ Args: { "p_ingredient_id": string,"p_key": string,"p_note": string,"p_quantity": number }; Returns: undefined
                           },
"refresh_sold_out":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"report":
{ Args: { "p_channels"?: (string)[],"p_from": string,"p_to": string }; Returns: Json
                           },
"require_counter_staff":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"require_stock_staff":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"rider_move":
{ Args: { "p_order_id": string,"p_to": Database["public"]['Enums']["order_status"] }; Returns: undefined
                           },
"rider_orders":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"save_customer_notes":
{ Args: { "p_allergies": string,"p_notes": string,"p_phone": string }; Returns: undefined
                           },
"save_feast":
{ Args: { "p_feast": Json,"p_id"?: string,"p_items": Json }; Returns: string
                           },
"save_recipe":
{ Args: { "p_item_id": string,"p_lines": Json }; Returns: undefined
                           },
"send_campaign_to":
{ Args: { "p_campaign_id": string,"p_customer_id": string }; Returns: Json
                           },
"staff_display_name":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"submit_utr":
{ Args: { "p_proof"?: string,"p_token": string,"p_utr": string }; Returns: undefined
                           },
"table_availability":
{ Args: { "p_guests": number,"p_starts": string }; Returns: Json
                           },
"table_state":
{ Args: { "p_starts": string,"p_table_id": string }; Returns: string
                           },
"upi_ready":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"write_activity":
{ Args: { "p_action": string,"p_details": Json,"p_entity_id": string,"p_entity_type": string }; Returns: undefined
                           }
          }
          Enums: {
            "ingredient_unit": "kg"|"litre"|"piece","notify_status": "queued"|"sent"|"delivered"|"failed","order_status": "payment_pending"|"waiting"|"accepted"|"preparing"|"ready"|"out_for_delivery"|"completed"|"rejected"|"cancelled","order_type": "dine_in"|"takeaway"|"delivery","pay_method": "cash"|"upi"|"app","payment_method": "shop"|"upi","payment_status": "unpaid"|"paid","reservation_status": "pending"|"confirmed"|"arrived"|"completed"|"cancelled"|"no_show","staff_role": "owner"|"cashier"|"kitchen"|"manager"|"store_keeper"|"rider","stock_kind": "purchase"|"order"|"order_return"|"wastage"|"count"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "ingredient_unit": ["kg", "litre", "piece"],"notify_status": ["queued", "sent", "delivered", "failed"],"order_status": ["payment_pending", "waiting", "accepted", "preparing", "ready", "out_for_delivery", "completed", "rejected", "cancelled"],"order_type": ["dine_in", "takeaway", "delivery"],"pay_method": ["cash", "upi", "app"],"payment_method": ["shop", "upi"],"payment_status": ["unpaid", "paid"],"reservation_status": ["pending", "confirmed", "arrived", "completed", "cancelled", "no_show"],"staff_role": ["owner", "cashier", "kitchen", "manager", "store_keeper", "rider"],"stock_kind": ["purchase", "order", "order_return", "wastage", "count"]
          }
        }
} as const
