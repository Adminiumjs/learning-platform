/**
 * The school's people, as Adminium is told of them (`people`): one claimed
 * table for every customer person (D31). A mail's first name is the first
 * word of the name.
 *
 * Copies of a person kept on other tables are declared, so finding, exporting
 * and erasing a person reaches them: a seat invitation keeps the address it
 * went to, and the outbox the address each mail went to. Purchases and
 * payments are money the law keeps (`keep`): an erasure leaves them. A withdrawal
 * sent by the form carries what was typed and links to nobody: it is found by the
 * address and the name.
 */
import { withdrawalPeopleCopies } from "@adminiumjs/legal-kit/manifest";

export const PEOPLE = [
  {
    table: "people",
    kind: "people",
    email: "email",
    name: "name",
    firstName: "firstWordOfName",
    language: "language",
    copies: [
      { table: "sign_ups", column: "email", holds: "email", via: "person_id" },
      { table: "sign_ups", column: "name", holds: "name", via: "person_id" },
      { table: "seat_holders", column: "email", holds: "email", via: "person_id" },
      { table: "certificates", column: "full_name", holds: "name", via: "person_id" },
      { table: "outbox", column: "to_address", holds: "email", via: "person_id" },
      // The invoice keeps the name it went out with, for the tax years (`keep`).
      { table: "fee_invoices", column: "billed_to", holds: "name", via: "buyer_id" },
      ...withdrawalPeopleCopies("withdrawal_notices"),
    ],
  },
];
