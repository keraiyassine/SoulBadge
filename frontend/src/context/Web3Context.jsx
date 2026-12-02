import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ethers } from "ethers";
import contractConfig from "../config/contract.json";

const Web3Context = createContext(null);

const EXPECTED_CHAIN_ID = contractConfig.chainId || 31337;
const RPC_URL = contractConfig.rpcUrl || "http://127.0.0.1:8545";
const NO_ROLES = { isAdmin: false, isIssuer: false };

/**
 * Module C (Member 3) — wallet connection, network guard and role detection.
 *
 * - Reads go through a JSON-RPC provider, so every read-only page (Public
 *   Verifier, gallery, timeline) works without MetaMask.
 * - Writes need MetaMask on the local chain; `writeContract` is null otherwise.
 * - Detects an already-connected wallet and its network on page load (no popup).
 * - Follows account and network switches without a page reload.
 */
export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [signer, setSigner] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [roles, setRoles] = useState(NO_ROLES);
  const [error, setError] = useState("");
  const [nodeOnline, setNodeOnline] = useState(null); // null = still checking
  const [contractFound, setContractFound] = useState(null);
  const syncId = useRef(0);

  const readProvider = useMemo(() => new ethers.JsonRpcProvider(RPC_URL, undefined, { staticNetwork: true }), []);

  const readContract = useMemo(() => {
    if (!contractConfig.address || !contractConfig.abi?.length) return null;
    return new ethers.Contract(contractConfig.address, contractConfig.abi, readProvider);
  }, [readProvider]);

  const wrongNetwork = chainId !== null && chainId !== EXPECTED_CHAIN_ID;

  const writeContract = useMemo(() => {
    if (!signer || wrongNetwork || !readContract) return null;
    return new ethers.Contract(contractConfig.address, contractConfig.abi, signer);
  }, [signer, wrongNetwork, readContract]);

  // Is the local node up, and is our contract deployed on it (it vanishes when the node restarts)?
  const checkNode = useCallback(async () => {
    try {
      await readProvider.getBlockNumber();
      setNodeOnline(true);
      if (contractConfig.address) {
        const code = await readProvider.getCode(contractConfig.address);
        setContractFound(code !== "0x");
      }
    } catch {
      setNodeOnline(false);
    }
  }, [readProvider]);

  useEffect(() => {
    checkNode();
    const id = setInterval(checkNode, 5000);
    return () => clearInterval(id);
  }, [checkNode]);

  const refreshRoles = useCallback(
    async (addr) => {
      if (!readContract || !addr) return setRoles(NO_ROLES);
      try {
        const [isAdmin, isIssuer] = await Promise.all([readContract.isAdmin(addr), readContract.isIssuer(addr)]);
        setRoles({ isAdmin, isIssuer });
      } catch {
        setRoles(NO_ROLES);
      }
    },
    [readContract]
  );

  /** Re-read wallet state. `request` = true opens the MetaMask popup. */
  const syncWallet = useCallback(
    async (request = false) => {
      if (!window.ethereum) return;
      const myId = ++syncId.current; // ignore results from older overlapping calls
      const browserProvider = new ethers.BrowserProvider(window.ethereum, "any");
      const accounts = await browserProvider.send(request ? "eth_requestAccounts" : "eth_accounts", []);
      const network = await browserProvider.getNetwork();
      if (myId !== syncId.current) return;

      setChainId(Number(network.chainId));
      if (!accounts.length) {
        setAccount(null);
        setSigner(null);
        setRoles(NO_ROLES);
        return;
      }
      const activeSigner = await browserProvider.getSigner(accounts[0]);
      const addr = ethers.getAddress(accounts[0]);
      if (myId !== syncId.current) return;
      setSigner(activeSigner);
      setAccount(addr);
      await refreshRoles(addr);
    },
    [refreshRoles]
  );

  const connectWallet = useCallback(async () => {
    setError("");
    if (!window.ethereum) {
      setError("MetaMask not detected. Install MetaMask to sign transactions (read-only pages still work).");
      return;
    }
    try {
      await syncWallet(true);
    } catch (err) {
      setError(err?.code === 4001 ? "Connection request rejected in MetaMask." : err?.shortMessage || err?.message || "Failed to connect wallet");
    }
  }, [syncWallet]);

  /** Ask MetaMask to switch to (or add) the local Hardhat network. */
  const switchToLocalNetwork = useCallback(async () => {
    if (!window.ethereum) return;
    const hexId = "0x" + EXPECTED_CHAIN_ID.toString(16);
    setError("");
    try {
      await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] });
    } catch (err) {
      if (err?.code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [{
              chainId: hexId,
              chainName: "Hardhat Localhost",
              rpcUrls: [RPC_URL],
              nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
            }],
          });
        } catch (addErr) {
          setError(addErr?.message || "Could not add the local network to MetaMask.");
        }
      } else if (err?.code !== 4001) {
        setError(err?.message || "Could not switch network.");
      }
    }
  }, []);

  // Silent detection on load + listeners for account / network switches.
  useEffect(() => {
    if (!window.ethereum) return;
    syncWallet(false).catch(() => {});
    const onAccounts = () => syncWallet(false).catch(() => {});
    const onChain = () => syncWallet(false).catch(() => {});
    window.ethereum.on("accountsChanged", onAccounts);
    window.ethereum.on("chainChanged", onChain);
    return () => {
      window.ethereum.removeListener("accountsChanged", onAccounts);
      window.ethereum.removeListener("chainChanged", onChain);
    };
  }, [syncWallet]);

  const value = {
    account,
    chainId,
    expectedChainId: EXPECTED_CHAIN_ID,
    wrongNetwork,
    roles,
    refreshRoles: () => refreshRoles(account),
    readContract,
    readProvider,
    writeContract,
    connectWallet,
    switchToLocalNetwork,
    hasMetaMask: typeof window !== "undefined" && !!window.ethereum,
    error,
    nodeOnline,
    contractFound,
    contractAddress: contractConfig.address,
  };

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3() {
  return useContext(Web3Context);
}
