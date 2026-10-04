export interface WikiArticle {
  slug: string
  category: string
  title: string
  summary: string
  paragraphs: string[]
  related: string[]
}

export const WIKI_CATEGORIES = [
  'Getting Started',
  'Cost Basics',
  'Pricing Basics',
  'Project Pricing',
  'Commercial Pricing',
  'Recurring Pricing',
  'Payment & Tax',
  'Examples',
  'Quick Reference',
] as const

export const WIKI_ARTICLES: WikiArticle[] = [
  {
    slug: 'what-is-a-quotation',
    category: 'Getting Started',
    title: 'What is a Quotation?',
    summary: 'A quotation is a priced offer for a defined scope. It is not an invoice and it is not a guess.',
    paragraphs: [
      'A quotation tells the customer what you will deliver, what it costs them, and which conditions apply. The number on it comes from the Calculator: estimated delivery cost, allocated overhead, risk reserve, then the target gross margin.',
      'The Wiki explains the words. The Calculator produces the figures. The AI Assistant can explain those figures and draft wording. None of those modules replaces your decision to send the price.',
    ],
    related: ['estimate-vs-quotation-vs-invoice', 'quotation-lifecycle', 'basic-terms'],
  },
  {
    slug: 'estimate-vs-quotation-vs-invoice',
    category: 'Getting Started',
    title: 'Estimate vs Quotation vs Invoice',
    summary: 'An estimate is a rough view. A quotation is an offer. An invoice asks to be paid.',
    paragraphs: [
      'An estimate is an early indication while scope is still moving. A quotation is a specific offer for a defined scope, price, and set of assumptions. An invoice bills work that was agreed, or a milestone that is due.',
      'Changing the scope after a quotation is a change request. It is not an edit that silently spends the risk reserve, and it is not an invoice until the customer has agreed to the change.',
    ],
    related: ['what-is-a-quotation', 'change-requests', 'quotation-lifecycle'],
  },
  {
    slug: 'quotation-lifecycle',
    category: 'Getting Started',
    title: 'Quotation Lifecycle',
    summary: 'Learn the terms, calculate the price, review the numbers, then decide.',
    paragraphs: [
      'A practical path is: open an inquiry on the Lifecycle tab, define the scope, calculate the price, review the analysis, then approve what the customer is allowed to see. The Lifecycle tab records the stage. A sent version stays as history; a material change becomes the next revision.',
      'If you change an input, calculate again. The Assistant explains the latest calculator result. It does not replace that result with a different official price. You approve the final number before a proposal is created.',
    ],
    related: ['what-is-a-quotation', 'formulas', 'quotation-checklist'],
  },
  {
    slug: 'basic-terms',
    category: 'Getting Started',
    title: 'Basic Quotation Terms',
    summary: 'Cost, price, margin, markup, tax, and reserve are different amounts.',
    paragraphs: [
      'Cost is what the work is expected to consume. Selling price is what the customer is offered before tax. Gross profit is selling price minus adjusted cost. Gross margin is that profit as a share of the selling price. Markup is profit as a share of cost.',
      'Risk reserve is an internal allowance for uncertainty. Tax is added after the pre-tax price. Customer total is the pre-tax price plus tax. Mixing these words is how a 40% markup gets described as a 40% profit.',
    ],
    related: ['margin-vs-markup', 'risk-reserve', 'taxes'],
  },
  {
    slug: 'cost',
    category: 'Cost Basics',
    title: 'Cost',
    summary: 'A cost is expected consumption. Profit, tax, and the risk reserve are not costs.',
    paragraphs: [
      'Each peso belongs in one layer: labor, a direct expense, overhead, the risk reserve, profit, or tax. Putting the same peso in two layers makes the price look more expensive than the work is.',
      'The Calculator adds labor and direct expenses into direct cost, then allocated overhead, then the risk reserve. That total is the adjusted cost used for the selling price.',
    ],
    related: ['direct-cost', 'overhead', 'risk-reserve', 'profit'],
  },
  {
    slug: 'labor-cost',
    category: 'Cost Basics',
    title: 'Labor Cost',
    summary: 'Labor is role hours times the internal hourly cost.',
    paragraphs: [
      'Internal delivery time is labor. Dedicated project management hours are labor. General management of the company is overhead. Sales and pre-sales time is usually kept out of the project price and tracked separately.',
      'Warranty time is either extra labor or part of the risk reserve, not both. Outsourcing is external labor and is not also entered as internal hours.',
    ],
    related: ['direct-cost', 'outsourcing', 'overhead'],
  },
  {
    slug: 'direct-cost',
    category: 'Cost Basics',
    title: 'Direct Cost',
    summary: 'Direct cost is labor plus costs that would not exist without this project.',
    paragraphs: [
      'Materials, project software, client infrastructure, project travel, project-specific administration, and outsourcing sit with labor in the direct cost. Rent, utilities, and general administration do not.',
      'Complexity and urgency can scale the effort or the direct cost once. They are not added again as risk points.',
    ],
    related: ['labor-cost', 'materials', 'overhead', 'complexity'],
  },
  {
    slug: 'materials',
    category: 'Cost Basics',
    title: 'Materials',
    summary: 'Materials are quantity times unit cost for items this project consumes.',
    paragraphs: [
      'A project that buys ten units at a known unit cost should price quantity times unit cost. A single total is only a shortcut when the quantity breakdown is unknown.',
      'Client-provided materials and pure pass-through purchases can stay in the direct cost while being left out of the risk base, so uncertainty is not added to money that has a fixed vendor price.',
    ],
    related: ['direct-cost', 'risk-reserve'],
  },
  {
    slug: 'software-and-tools',
    category: 'Cost Basics',
    title: 'Software & Tools',
    summary: 'A license bought for this project is direct. A shared tool is allocated.',
    paragraphs: [
      'Project-specific software is a direct cost. A shared subscription is not copied in full onto every quotation. An allocation percent charges only this project’s share. A ₱12,000 shared tool at 10% contributes ₱1,200.',
      'Leaving the allocation blank charges the full amount, which is right only when the project truly consumes the whole license.',
    ],
    related: ['direct-cost', 'overhead', 'infrastructure'],
  },
  {
    slug: 'infrastructure',
    category: 'Cost Basics',
    title: 'Infrastructure',
    summary: 'Client infrastructure is direct. Shared infrastructure is allocated.',
    paragraphs: [
      'Servers, domains, storage, and API usage caused by this project are direct infrastructure. Shared platforms use an allocation percent, the same way shared software does.',
      'A line that is really general overhead should be marked as overhead. It then leaves the direct cost so it is not counted twice.',
    ],
    related: ['software-and-tools', 'overhead', 'direct-cost'],
  },
  {
    slug: 'outsourcing',
    category: 'Cost Basics',
    title: 'Outsourcing',
    summary: 'Outsourcing is external labor bought for this project.',
    paragraphs: [
      'A contractor, an external trainer, or a deployment provider is outsourcing. Those hours are not also entered as internal labor.',
      'The vendor’s invoice is a direct cost. Your own coordination time, if you track it, is separate internal labor.',
    ],
    related: ['labor-cost', 'direct-cost'],
  },
  {
    slug: 'transportation',
    category: 'Cost Basics',
    title: 'Transportation',
    summary: 'Project travel is direct. Ordinary commuting is not.',
    paragraphs: [
      'Flights, site visits, and shipping required by the project are direct costs. The daily commute to your own office is not a project expense.',
      'Enter only the travel this quotation causes. General vehicle costs belong in overhead if they are recovered at all.',
    ],
    related: ['direct-cost', 'overhead'],
  },
  {
    slug: 'overhead',
    category: 'Cost Basics',
    title: 'Overhead',
    summary: 'Overhead is the allocated share of running the business, added after direct cost.',
    paragraphs: [
      'Rent, utilities, general administration, and shared management are overhead. The default method is a percent of direct cost. You can also use a fixed allocation, or both.',
      'Overhead is not the risk reserve, and it is not profit. Cost before risk is direct cost plus allocated overhead.',
    ],
    related: ['direct-cost', 'risk-reserve', 'formulas'],
  },
  {
    slug: 'profit',
    category: 'Pricing Basics',
    title: 'Profit',
    summary: 'Profit is what remains after cost. It is never entered as a cost.',
    paragraphs: [
      'Gross profit on a quotation is the pre-tax selling price minus the adjusted cost. The adjusted cost already includes the risk reserve, which is an allowance, not money already spent and not guaranteed profit.',
      'A higher price raises profit only if the cost stays the same. Discounting the price reduces profit and the gross margin.',
    ],
    related: ['gross-profit', 'gross-margin', 'risk-reserve'],
  },
  {
    slug: 'gross-profit',
    category: 'Pricing Basics',
    title: 'Gross Profit',
    summary: 'Gross profit is the pre-tax selling price minus adjusted cost.',
    paragraphs: [
      'If the adjusted cost is ₱300,000 and the pre-tax price is ₱500,000, gross profit is ₱200,000. Tax is not subtracted inside this figure, and it is not added into the cost.',
      'The customer total can be higher than ₱500,000 once tax is added. Margin still uses the ₱500,000 pre-tax price.',
    ],
    related: ['gross-margin', 'taxes', 'profit'],
  },
  {
    slug: 'gross-margin',
    category: 'Pricing Basics',
    title: 'Gross Margin',
    summary: 'Gross margin is the share of the selling price that remains as gross profit.',
    paragraphs: [
      'Gross margin = gross profit ÷ pre-tax selling price. A 40% gross margin means ₱0.40 of each peso of price is profit, and ₱0.60 covers the adjusted cost.',
      'The price for a target margin is adjusted cost ÷ (1 − margin). Cost ₱300,000 at 40% margin is ₱300,000 ÷ 0.60 = ₱500,000. That is not the same as adding 40% to the cost.',
    ],
    related: ['markup', 'margin-vs-markup', 'pricing-methods'],
  },
  {
    slug: 'markup',
    category: 'Pricing Basics',
    title: 'Markup',
    summary: 'Markup adds a percentage on top of cost.',
    paragraphs: [
      'Price = cost × (1 + markup). Cost ₱100,000 with a 40% markup is ₱140,000. Profit is ₱40,000. The gross margin on that price is ₱40,000 ÷ ₱140,000, about 28.57%.',
      'Markup is a natural method for simple product resale. Professional services, projects, and custom development usually target a gross margin instead.',
    ],
    related: ['gross-margin', 'margin-vs-markup', 'example-product'],
  },
  {
    slug: 'margin-vs-markup',
    category: 'Pricing Basics',
    title: 'Margin vs Markup',
    summary: 'The same percentage is a different price depending on which method you use.',
    paragraphs: [
      'Margin is profit divided by price. Markup is profit divided by cost. Convert with margin = markup ÷ (1 + markup), and markup = margin ÷ (1 − margin).',
      'A 40% markup produces about a 28.57% gross margin. A 40% gross margin requires about a 66.67% markup. Saying “40% profit” means a 40% gross margin unless you explicitly mean markup.',
    ],
    related: ['gross-margin', 'markup', 'pricing-methods'],
  },
  {
    slug: 'pricing-methods',
    category: 'Pricing Basics',
    title: 'Pricing Methods',
    summary: 'Choose markup or gross margin, then keep that meaning for the whole quote.',
    paragraphs: [
      'Method A, markup, answers “add this percent to my cost.” Method B, gross margin, answers “I want this percent of the selling price to remain as gross profit.” The Calculator default for services and projects is gross margin. Product resale defaults to markup. You can change the method.',
      'The minimum acceptable gross margin stays a margin even when you price with markup. The comparison table on the Calculator shows both methods against the same adjusted cost.',
    ],
    related: ['margin-vs-markup', 'price-ranges', 'minimum-margin'],
  },
  {
    slug: 'price-ranges',
    category: 'Pricing Basics',
    title: 'Price Ranges',
    summary: 'Minimum, target, and premium are three prices from one adjusted cost.',
    paragraphs: [
      'The minimum price is the lowest gross margin you are willing to accept. The target is the price you intend to offer. The premium is a higher margin for priority, risk, or a wider scope.',
      'Typical starting bands, as gross margin, are product resale 20–35%, standard service 30–45%, consulting 40–60%, custom software 40–55%, a complex project 45–55%, and maintenance or managed support 40–60%. These are defaults. The quotation you send is the one you approve.',
    ],
    related: ['minimum-margin', 'pricing-methods', 'commercial-plans'],
  },
  {
    slug: 'scope',
    category: 'Project Pricing',
    title: 'Scope',
    summary: 'Scope is what the quotation includes. Anything else is a change.',
    paragraphs: [
      'The price covers the deliverables you describe. Assumptions and exclusions tell the customer what was included in the cost and what was left out.',
      'Risk can be one rate for the whole scope, a rate on each scope item, or a rate on each phase. New requirements after approval are change requests.',
    ],
    related: ['change-requests', 'risk', 'phased-pricing'],
  },
  {
    slug: 'complexity',
    category: 'Project Pricing',
    title: 'Complexity',
    summary: 'Complexity scales the effort. It is not also a risk percentage.',
    paragraphs: [
      'A more complex delivery takes more hours or a higher effort multiplier. That increase is already inside the labor or direct cost.',
      'Adding the same complexity again as risk reserve points would charge the uncertainty twice. The Calculator keeps complexity in the cost and risk in the reserve.',
    ],
    related: ['urgency', 'customization', 'risk-reserve'],
  },
  {
    slug: 'urgency',
    category: 'Project Pricing',
    title: 'Urgency',
    summary: 'Urgency scales schedule cost. It is not also a risk percentage.',
    paragraphs: [
      'Rush work can multiply the direct cost because people, sequencing, or overtime change. That multiplier is the urgency adjustment.',
      'A tight deadline can still be described as a risk factor when it creates uncertainty beyond the extra cost you already entered. Do not turn the same rush multiplier into a second percentage.',
    ],
    related: ['complexity', 'risk', 'commercial-plans'],
  },
  {
    slug: 'customization',
    category: 'Project Pricing',
    title: 'Customization',
    summary: 'Customization scales how much of the work is built for this customer.',
    paragraphs: [
      'Standard delivery uses the base effort. Heavier customization multiplies that effort once. It does not create a second profit percentage.',
      'If a feature is optional rather than required, keep it as its own scope item or a later phase so the customer can see the price of the extra work.',
    ],
    related: ['complexity', 'scope', 'phased-pricing'],
  },
  {
    slug: 'risk',
    category: 'Project Pricing',
    title: 'Risk',
    summary: 'Risk is uncertainty inside the approved scope, expressed as a level or a percentage.',
    paragraphs: [
      'Levels run from very low through extreme. Optional scores for scope, technical, schedule, client, and operational risk can suggest a level. You can override the level or the percentage. The recommendation and the value you applied are both kept.',
      'Automatic risk stops at the configured maximum and asks for a manual review. An explicit percentage above that maximum is allowed, and it is still flagged for review.',
    ],
    related: ['risk-reserve', 'complexity', 'change-requests'],
  },
  {
    slug: 'risk-reserve',
    category: 'Project Pricing',
    title: 'Risk Reserve',
    summary: 'The reserve protects the quotation’s economics. It is not guaranteed cost or guaranteed profit.',
    paragraphs: [
      'Risk reserve = risk base × risk percent. The usual base is direct cost plus allocated overhead, excluding pass-through items you mark out of the base. Adjusted cost = risk base + reserve. The target selling price is calculated from the adjusted cost.',
      'The reserve is an internal allowance. It is not an actual expense, not a tax, and not a separate customer charge. Unused reserve is not a refund. Work outside the approved scope does not spend it. On a time-and-materials quote the percentage can step down, because extra effort can be billed.',
    ],
    related: ['risk', 'overhead', 'formulas'],
  },
  {
    slug: 'change-requests',
    category: 'Project Pricing',
    title: 'Change Requests',
    summary: 'New requirements are priced as changes. They do not automatically consume the reserve.',
    paragraphs: [
      'A change request is scope the original quotation did not include. It gets its own cost and its own price. The original risk reserve stays attached to the original uncertainty.',
      'Included support belongs in the project. Recurring support is priced on its own. Out-of-scope support is a change request.',
    ],
    related: ['scope', 'risk-reserve', 'maintenance'],
  },
  {
    slug: 'discounts',
    category: 'Commercial Pricing',
    title: 'Discounts',
    summary: 'A discount is subtracted from the pre-tax selling price and recalculates the margin.',
    paragraphs: [
      'Show the original margin, the discounted margin, and the reduction in percentage points. A drop from 40% to 33.33% is 6.67 points, not a new mystery rate.',
      'A discount above the allowed limit needs approval. If the discounted margin falls under the minimum, the Calculator warns you. It does not approve the discount. Alternatives include a smaller scope, a later phase, a longer support term, or keeping the original price.',
    ],
    related: ['minimum-margin', 'negotiation', 'gross-margin'],
  },
  {
    slug: 'minimum-margin',
    category: 'Commercial Pricing',
    title: 'Minimum Margin',
    summary: 'The minimum is always a gross margin, including when the price was built with markup.',
    paragraphs: [
      'If your price produces less than the minimum gross margin, the Calculator shows the cost, selling price, gross profit, gross margin, the minimum, and the shortfall in percentage points.',
      'You may confirm a price below that floor. The confirmation is recorded on the proposal notes. It is not hidden inside the customer document.',
    ],
    related: ['gross-margin', 'discounts', 'price-ranges'],
  },
  {
    slug: 'negotiation',
    category: 'Commercial Pricing',
    title: 'Negotiation',
    summary: 'Negotiation trades scope, timing, or commitment. It does not invent a new official price.',
    paragraphs: [
      'The opening figure, the aim, and the floor all come from the Calculator. A lower customer budget is a reason to reduce scope, phase the work, or change the support and payment structure.',
      'The AI Assistant can explain those options. It should quote the calculator’s prices. It should not replace the target with a number it prefers.',
    ],
    related: ['budget-vs-price', 'discounts', 'phased-pricing'],
  },
  {
    slug: 'budget-vs-price',
    category: 'Commercial Pricing',
    title: 'Budget vs Price',
    summary: 'A customer budget is a constraint. The calculated price is the offer for the current scope.',
    paragraphs: [
      'When the budget is below the target, the gap is target minus budget. Closing that gap by cutting the rate hides the missing scope. Closing it by moving work to a later phase keeps the economics visible.',
      'Enter the budget in the Calculator so the phase and managed-service figures are calculated. The Assistant then explains those figures.',
    ],
    related: ['phased-pricing', 'negotiation', 'commercial-plans'],
  },
  {
    slug: 'phased-pricing',
    category: 'Commercial Pricing',
    title: 'Phased Pricing',
    summary: 'Phasing splits delivery. It does not discount the same scope.',
    paragraphs: [
      'Phase 1 is a smaller approved scope at a calculated price. Phase 2 is the remainder, quoted on its own cost. Each phase can carry its own risk percent.',
      'A phase price still follows the same stack: direct cost, overhead, risk reserve, then margin. Dropping a phase is not the same as giving a discount on the full project.',
    ],
    related: ['scope', 'budget-vs-price', 'risk'],
  },
  {
    slug: 'commercial-plans',
    category: 'Commercial Pricing',
    title: 'Commercial Plans',
    summary: 'A commercial plan is a structure around the calculated price: fixed, phased, or recurring.',
    paragraphs: [
      'Fixed price keeps the full risk reserve inside the adjusted cost, because extra effort cannot be billed later. Time and materials can use a lower reserve when overruns are billable.',
      'Support, a longer term, or payment on signing can be the exchange for a discount. The discounted price is still checked against the minimum margin.',
    ],
    related: ['pricing-methods', 'managed-support', 'payment-terms'],
  },
  {
    slug: 'maintenance',
    category: 'Recurring Pricing',
    title: 'Maintenance',
    summary: 'Maintenance profitability stands on its own, apart from the build.',
    paragraphs: [
      'Included warranty or hypercare can be labor in the project, or part of the risk reserve, not both. After that, monthly maintenance is a separate price.',
      'When support hours or monitoring are entered, the monthly fee follows those costs plus overhead and the maintenance margin. Otherwise it is a percent of the development price, inside the configured band. The margin is the margin for that billing period.',
    ],
    related: ['managed-support', 'recurring-revenue', 'change-requests'],
  },
  {
    slug: 'managed-support',
    category: 'Recurring Pricing',
    title: 'Managed Support',
    summary: 'Managed support is an ongoing service with its own cost and margin.',
    paragraphs: [
      'A managed offer can start with a smaller setup price and continue as a monthly fee. The monthly fee is priced from the support cost, not by shaving the project margin until the build looks cheap.',
      'Out-of-scope incidents and new features stay change requests unless the contract explicitly includes them.',
    ],
    related: ['maintenance', 'subscription', 'example-managed'],
  },
  {
    slug: 'subscription',
    category: 'Recurring Pricing',
    title: 'Subscription',
    summary: 'A subscription price is the recurring selling price, not a slice of the project invoice.',
    paragraphs: [
      'For a subscription, the amount the customer pays each period is the price. Gross margin for that period uses that period’s cost and that period’s price.',
      'Do not mix the first build invoice and the monthly fee into one margin percentage and call it the subscription margin.',
    ],
    related: ['recurring-revenue', 'contract-value', 'maintenance'],
  },
  {
    slug: 'recurring-revenue',
    category: 'Recurring Pricing',
    title: 'Recurring Revenue',
    summary: 'Recurring revenue is the fee that repeats after the initial delivery.',
    paragraphs: [
      'First-year value can add the initial price and the recurring fees. Second-year value is the recurring fees alone. Those are commercial views. Each one still has its own cost.',
      'A discount on the build does not automatically discount the recurring fee, unless you decide that it does and calculate the fee again.',
    ],
    related: ['contract-value', 'subscription', 'maintenance'],
  },
  {
    slug: 'contract-value',
    category: 'Recurring Pricing',
    title: 'Contract Value',
    summary: 'Contract value is the sum of the agreed prices over the agreed term.',
    paragraphs: [
      'A 12-month support agreement at a monthly fee has a contract value of fee × 12, plus any initial price you included. Extending the term changes the value. It is one way to respond to a discount request without cutting the build rate.',
      'The gross margin of the contract is not the average of unrelated percentages. Use the contract’s revenue and the contract’s cost.',
    ],
    related: ['recurring-revenue', 'payment-terms', 'discounts'],
  },
  {
    slug: 'payment-terms',
    category: 'Payment & Tax',
    title: 'Payment Terms',
    summary: 'Payment terms say when the calculated price is collected.',
    paragraphs: [
      'A deposit, milestone, and final payment split the same selling price. They do not change the cost or the margin unless the commercial deal itself changes.',
      'Asking for payment on signing can be the condition for a discount. The discount is then applied to the price, and the milestones are recalculated on the discounted amount.',
    ],
    related: ['milestones', 'discounts', 'taxes'],
  },
  {
    slug: 'milestones',
    category: 'Payment & Tax',
    title: 'Milestones',
    summary: 'Milestone percentages have to add up to 100%.',
    paragraphs: [
      'Each milestone is a label, a percent, and an amount. The amounts are portions of the final pre-tax price. If the percents total 90% or 110%, the schedule is not ready to send.',
      'The Calculator blocks a proposal while the schedule is short or over. Fix the percents. Do not hide the difference inside the last line without showing it.',
    ],
    related: ['payment-terms', 'quotation-checklist'],
  },
  {
    slug: 'taxes',
    category: 'Payment & Tax',
    title: 'Taxes',
    summary: 'Tax is added after the pre-tax price. Margin does not use the customer total.',
    paragraphs: [
      'Net selling price, tax, and customer total are three figures. Customer total = final pre-tax price + tax. A 12% tax on ₱500,000 is ₱60,000, and the customer total is ₱560,000.',
      'Gross margin uses ₱500,000, not ₱560,000. Tax is not a cost component and it is not profit.',
    ],
    related: ['gross-margin', 'gross-profit', 'formulas'],
  },
  {
    slug: 'example-product',
    category: 'Examples',
    title: 'Product',
    summary: 'A teaching example of product resale. It is not a live quotation.',
    paragraphs: [
      'A product that costs ₱100,000 with a 40% markup sells for ₱140,000. Gross profit is ₱40,000. Gross margin is about 28.57%. Markup is the usual starting method for simple resale.',
      'Enter the real unit cost, quantity, overhead, and tax in the Calculator when you price a product you sell. This page does not calculate that quote.',
    ],
    related: ['markup', 'margin-vs-markup', 'materials'],
  },
  {
    slug: 'example-service',
    category: 'Examples',
    title: 'Service',
    summary: 'A teaching example of a standard service priced on gross margin.',
    paragraphs: [
      'A service with ₱100,000 of adjusted cost and a 40% target gross margin is priced at ₱100,000 ÷ 0.60 = ₱166,666.67. Profit is ₱66,666.67. The matching markup is about 66.67%.',
      'Standard service bands often start around 30–45% gross margin. Use the Calculator for the actual hours, expenses, and overhead.',
    ],
    related: ['gross-margin', 'labor-cost', 'price-ranges'],
  },
  {
    slug: 'example-consulting',
    category: 'Examples',
    title: 'Consulting',
    summary: 'Consulting is usually priced on gross margin, with labor as the main cost.',
    paragraphs: [
      'Consulting cost is mostly role hours times internal hourly cost, plus direct expenses such as project travel. A common target band is 40–60% gross margin.',
      'Pre-sales conversations are generally outside the delivery price. Discovery that is part of the sold work is labor.',
    ],
    related: ['labor-cost', 'price-ranges', 'transportation'],
  },
  {
    slug: 'example-software',
    category: 'Examples',
    title: 'Software Project',
    summary: 'A teaching walk-through of the full stack. The live numbers belong in the Calculator.',
    paragraphs: [
      'One illustration: direct cost ₱270,000, overhead 10% = ₱27,000, risk base ₱297,000, high risk 15% = ₱44,550, adjusted cost ₱341,550. A 40% gross margin prices that at ₱341,550 ÷ 0.60 = ₱569,250 before commercial rounding.',
      'That illustration is here so the stack is visible. Your project’s labor, software allocation, and risk level will differ. Calculate them. Do not reuse ₱569,250 as a template price.',
    ],
    related: ['risk-reserve', 'overhead', 'formulas'],
  },
  {
    slug: 'example-maintenance',
    category: 'Examples',
    title: 'Maintenance',
    summary: 'Maintenance is a monthly price with its own margin.',
    paragraphs: [
      'If support is 10 hours at an internal support rate, plus monitoring, that monthly cost takes overhead and then the maintenance margin. The resulting fee is the price for one billing period.',
      'If you have no support cost yet, a small percent of the development price can start the conversation. Recalculate when the real hours are known. Development margin and maintenance margin stay separate.',
    ],
    related: ['maintenance', 'recurring-revenue', 'example-managed'],
  },
  {
    slug: 'example-managed',
    category: 'Examples',
    title: 'Managed Service',
    summary: 'A managed service can start smaller and continue monthly.',
    paragraphs: [
      'The setup price covers onboarding. The monthly price covers the service you keep delivering. Each one has a cost, a reserve if the work is uncertain, and a margin.',
      'A customer who cannot afford the full build can start on a managed structure only after the Calculator has priced that structure. The Assistant can explain the option. It does not pick a new monthly fee on its own.',
    ],
    related: ['managed-support', 'budget-vs-price', 'subscription'],
  },
  {
    slug: 'formulas',
    category: 'Quick Reference',
    title: 'Formulas',
    summary: 'The official sequence the Calculator uses.',
    paragraphs: [
      'Direct cost = labor + materials + software + infrastructure + outsourcing + transportation + other direct costs. Cost before risk = direct cost + allocated overhead. Adjusted cost = cost before risk + risk reserve.',
      'Gross margin price = adjusted cost ÷ (1 − target margin). Markup price = adjusted cost × (1 + markup). Final selling price = selling price − discount. Customer total = final selling price + tax. The same inputs always produce the same result. Cost ₱300,000 at a 40% margin is ₱500,000.',
    ],
    related: ['gross-margin', 'markup', 'risk-reserve', 'taxes'],
  },
  {
    slug: 'common-mistakes',
    category: 'Quick Reference',
    title: 'Common Mistakes',
    summary: 'The mix-ups that change a price without looking like a decision.',
    paragraphs: [
      'Treating 40% markup as a 40% margin. Putting rent in labor and again in overhead. Charging a shared tool at 100% on every project. Counting warranty as labor and as risk reserve. Letting a change request spend the original reserve.',
      'Using the tax-inclusive total as the margin base. Hiding a below-minimum price without recording the override. Asking the Assistant for a better number instead of changing the scope and calculating again.',
    ],
    related: ['margin-vs-markup', 'overhead', 'risk-reserve', 'taxes'],
  },
  {
    slug: 'quotation-checklist',
    category: 'Quick Reference',
    title: 'Quotation Checklist',
    summary: 'Check the layers, the margin, the schedule, and what the customer is allowed to see.',
    paragraphs: [
      'Confirm every cost has one layer. Confirm overhead, risk reserve, and profit are separate. Confirm the pricing method is the one you meant. Confirm the gross margin is at or above the minimum, or that an override is recorded. Confirm milestone percents total 100%.',
      'Confirm tax sits on top of the pre-tax price. Confirm the customer document omits internal cost, the risk reserve, the floor, and profitability. Confirm new ideas are listed as exclusions or change requests.',
    ],
    related: ['formulas', 'milestones', 'risk-reserve', 'common-mistakes'],
  },
]

export function wikiArticle(slug: string | undefined) {
  return WIKI_ARTICLES.find((article) => article.slug === slug) ?? null
}

export function wikiInCategory(category: string) {
  return WIKI_ARTICLES.filter((article) => article.category === category)
}
