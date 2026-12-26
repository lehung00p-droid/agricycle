export type Ticket={id:string;order_id:string;opened_at:string} & (
 {title:string;unit:string|null;quantity:number} |
 {reason:string;revision:number;delta:string;due:string;gross:string|null;refunded:string;decision:string|null;mine:boolean|null;evidence:string|null;expired:boolean;
 receipts:{reference:string;amount:string;disposition:string;received:string;provider:string}[];
 intents:{code:string;link:string|null;version:number;amount:string;state:string;expires:string}[]});
export type Queue={cases:number;approvals:number;returns:number;total:number;items:Ticket[]};
