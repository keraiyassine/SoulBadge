import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import contractConfig from "../config/contract.json";

const Web3Context = createContext(null);

/**
 * Shared Day-1 Web3 context.
 * Member 3 (Module C) owns enhancing this with full Network Guard banners,
 * account-switch listeners, and human-readable Solidity custom error decoding.
 */
export function Web3Provider({ children }) {
  const [account, setAccount] = useState(null);
  const [signer, setSigner] = useState(null);
  const [chainId, setChainId] = useState(null);
  const [roles, setRoles] = useState({ isAdmin: false, isIssuer: false });
  const [error, setError] = useState("");

  const readProvider = useMemo(
    () => new ethers.JsonRpcProvider(contractConfig.rpcUrl || "http://127.0.0.1:8545"),
    []
  );

  const readContract = useMemo(() => {
    if (!contractConfig.address || !contractConfig.abi?.length) return null;
    return new ethers.Contract(contractConfig.address, contractConfig.abi, readProvider);
  }, [readProvider]);

  const writeContract = useMemo(() => {
    if (!signer || !contractConfig.address || !contractConfig.abi?.length) return null;
    return new ethers.Contract(contractConfig.address, contractConfig.abi, signer);
  }, [signer]);

  async function refreshRoles(addr) {
    if (!readContract || !addr) {
      setRoles({ isAdmin: false, isIssuer: false });
      return;
    }
    try {
      const [adminFlag, issuerFlag] = await Promise.all([
        readContract.isAdmin(addr),
        readContract.isIssuer(addr),
      ]);
      setRoles({ isAdmin: adminFlag, isIssuer: issuerFlag });
    } catch {
      setRoles({ isAdmin: false, isIssuer: false });
    }
  }

  async function connectWallet() {
    setError("");
    if (!window.ethereum) {
      setError("MetaMask not detected. Install MetaMask to sign transactions.");
      return;
    }
    try {
      const browserProvider = new ethers.BrowserProvider(window.ethereum);
      await browserProvider.send("eth_requestAccounts", []);
      const activeSigner = await browserProvider.getSigner();
      const addr = await activeSigner.getAddress();
      const network = await browserProvider.getNetwork();

      setSigner(activeSigner);
      setAccount(addr);
      setChainId(Number(network.chainId));
      await refreshRoles(addr);
    } catch (err) {
      setError(err?.shortMessage || err?.message || "Failed to connect wallet");
    }
  }

  useEffect(() => {
    if (!window.ethereum) return;
    const handleAccountsChanged = (accounts) => {
      if (!accounts.length) {
        setAccount(null);
        setSigner(null);
        setRoles({ isAdmin: false, isIssuer: false });
      } else {
        connectWallet();
      }
    };
    const handleChainChanged = () => window.location.reload();

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);
    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, []);

  const value = {
    account,
    chainId,
    expectedChainId: contractConfig.chainId || 31337,
    roles,
    readContract,
    writeContract,
    connectWallet,
    error,
    contractAddress: contractConfig.address,
  };

  return <Web3Context.Provider value={value}>{children}</Web3Context.Provider>;
}

export function useWeb3() {
  return useContext(Web3Context);
}
