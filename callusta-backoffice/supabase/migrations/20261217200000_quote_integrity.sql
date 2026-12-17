-- Quote integrity: the price a mechanic or towing company sends is the price
-- that gets accepted.
--
-- 0013's "job participants update" policy let the driver, the mechanic or the
-- towing company change any column of a quote, so a driver could set total = 1
-- and then call accept_quote. "assigned provider writes" let a mechanic insert
-- a second quote after the first one was sent.
--
-- Since 0028/0030 every legitimate quote write runs in a security definer RPC
-- (claim_job, submit_quote, accept_quote, decline_quote, rpc_fleet_decide_job),
-- which does not need these policies. Reads are unchanged.

drop policy "quotes: job participants update" on public.quotes;
drop policy "quotes: assigned provider writes" on public.quotes;
